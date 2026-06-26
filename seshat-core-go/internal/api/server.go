package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	runtimeconfig "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/config"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/ingestion"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/metrics"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schemaquality"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/sources"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

type schemaState struct {
	mu     sync.RWMutex
	raw    string
	schema schema.EventSchema
}

type server struct {
	state          *schemaState
	store          *store.EventStore
	sourceRegistry *sources.Registry
	config         runtimeconfig.Resolved
	startedAt      time.Time
}

func Serve(addr string, schemaPath string) error {
	resolved, err := runtimeconfig.LoadWithOverrides(runtimeconfig.Overrides{Listen: addr, SchemaPath: schemaPath})
	if err != nil {
		return err
	}
	return ServeResolved(resolved)
}

func ServeResolved(resolved runtimeconfig.Resolved) error {
	handler, err := NewHandlerWithConfig(resolved)
	if err != nil {
		return err
	}
	fmt.Printf("Seshat Go runtime listening on %s\n", resolved.Config.Server.Listen)
	if resolved.Source.Loaded {
		fmt.Printf("Loaded runtime config: %s\n", resolved.Source.Path)
	} else {
		fmt.Println("No seshat.yaml loaded; using built-in defaults")
	}
	return http.ListenAndServe(resolved.Config.Server.Listen, handler)
}

func NewHandler(schemaPath string) (http.Handler, error) {
	resolved, err := runtimeconfig.LoadWithOverrides(runtimeconfig.Overrides{SchemaPath: schemaPath})
	if err != nil {
		return nil, err
	}
	return NewHandlerWithConfig(resolved)
}

func NewHandlerWithConfig(resolved runtimeconfig.Resolved) (http.Handler, error) {
	loaded, err := schema.LoadSchemaFromFile(resolved.Config.Schema.Path)
	if err != nil {
		return nil, err
	}
	eventStore := store.NewEventStore()
	s := &server{
		state: &schemaState{
			raw:    loaded.RawYAML,
			schema: loaded.Schema,
		},
		store:     eventStore,
		config:    resolved,
		startedAt: time.Now(),
	}
	s.sourceRegistry = sources.NewRegistryWithOptions(func(line string, service string) (sources.ProcessResult, error) {
		s.state.mu.RLock()
		eventSchema := s.state.schema
		s.state.mu.RUnlock()
		output, ok := ingestion.ProcessLine(line, service, eventSchema, s.store)
		if !ok {
			return sources.ProcessResult{}, nil
		}
		return sources.ProcessResult{
			EventType:  output.Result.EventType,
			Redactions: output.RedactionCounts.Email + output.RedactionCounts.Token + output.RedactionCounts.UUID + output.RedactionCounts.ID + output.RedactionCounts.IP + output.RedactionCounts.Secret,
		}, nil
	}, sources.RegistryOptions{
		MinPollInterval: time.Duration(resolved.Config.Limits.SourcePollIntervalMinMS) * time.Millisecond,
		MaxPollInterval: time.Duration(resolved.Config.Limits.SourcePollIntervalMaxMS) * time.Millisecond,
		MaxLineBytes:    resolved.Config.Limits.MaxLineBytes,
	})
	if err := s.createConfiguredSources(); err != nil {
		return nil, err
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/health", s.health)
	if resolved.Config.Metrics.Enabled {
		mux.HandleFunc(resolved.Config.Metrics.Path, s.metrics)
	}
	mux.HandleFunc("/api/config", s.configStatus)
	mux.HandleFunc("/api/runtime/config", s.configStatus)
	mux.HandleFunc("/api/schema", s.schemaHandler)
	mux.HandleFunc("/api/schema/raw", s.schemaRaw)
	mux.HandleFunc("/api/schema/quality", s.schemaQuality)
	mux.HandleFunc("/api/classify", s.classify)
	mux.HandleFunc("/api/ingest", s.ingest)
	mux.HandleFunc("/api/events", s.events)
	mux.HandleFunc("/api/stats", s.stats)
	mux.HandleFunc("/api/demo/load", s.demoLoad)
	mux.HandleFunc("/api/demo/reset", s.demoReset)
	mux.HandleFunc("/api/sources", s.sources)
	mux.HandleFunc("/api/sources/", s.sourceByID)
	return withCORS(mux, resolved.Config.Server.CORS), nil
}

func (s *server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"service": "seshat-core-go",
		"version": "0.9.0",
		"mode":    "default",
		"sources": s.sourceRegistry.Summary(),
		"config":  runtimeconfig.SafeStatus(s.config).Source,
	})
}

func (s *server) metrics(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(metrics.Render(s.store.MetricsSnapshot(), s.sourceRegistry.MetricsSnapshot(), metrics.ConfigSnapshotFromResolved(s.config), s.startedAt)))
}

func (s *server) configStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	writeJSON(w, http.StatusOK, runtimeconfig.SafeStatus(s.config))
}

func (s *server) schemaHandler(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		s.state.mu.RLock()
		defer s.state.mu.RUnlock()
		writeJSON(w, http.StatusOK, s.state.schema)
	case http.MethodPut:
		var body struct {
			YAML string `json:"yaml"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.YAML == "" {
			writeJSON(w, http.StatusBadRequest, errorResponse("Schema validation failed"))
			return
		}
		parsed, err := schema.ParseEventSchemaFromYAML(body.YAML)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "message": "Schema validation failed", "issues": []map[string]string{{"path": "", "message": err.Error()}}})
			return
		}
		s.state.mu.Lock()
		s.state.raw = body.YAML
		s.state.schema = parsed
		s.state.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "message": "Schema updated", "schema": parsed})
	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

func (s *server) schemaRaw(w http.ResponseWriter, r *http.Request) {
	s.state.mu.RLock()
	defer s.state.mu.RUnlock()
	w.Header().Set("Content-Type", "text/yaml")
	_, _ = w.Write([]byte(s.state.raw))
}

func (s *server) schemaQuality(w http.ResponseWriter, r *http.Request) {
	s.state.mu.RLock()
	raw := s.state.raw
	eventSchema := s.state.schema
	s.state.mu.RUnlock()
	lint := schemaquality.LintSchemaRaw(raw)
	var coverage *schemaquality.CoverageResult
	status := "invalid"
	if lint.OK {
		status = "valid"
		c := schemaquality.CheckSchemaCoverage(eventSchema)
		coverage = &c
	}
	writeJSON(w, http.StatusOK, schemaquality.QualityReport{ValidationStatus: status, Lint: lint, Coverage: coverage})
}

func (s *server) classify(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	var body struct {
		LogLine string `json:"logLine"`
		Service string `json:"service"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.LogLine == "" {
		writeJSON(w, http.StatusBadRequest, errorResponse("Invalid classify request"))
		return
	}
	s.state.mu.RLock()
	eventSchema := s.state.schema
	s.state.mu.RUnlock()
	output, ok := ingestion.ProcessLine(body.LogLine, body.Service, eventSchema, s.store)
	if !ok {
		writeJSON(w, http.StatusBadRequest, errorResponse("Invalid classify request"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"result": output.Result, "diagnostic": output.Result.Diagnostic})
}

func (s *server) ingest(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	var body struct {
		Service string   `json:"service"`
		Lines   []string `json:"lines"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || len(body.Lines) == 0 {
		writeJSON(w, http.StatusBadRequest, errorResponse("Invalid ingest request"))
		return
	}
	if len(body.Lines) > s.config.Config.Limits.MaxBatchLines {
		writeJSON(w, http.StatusBadRequest, errorResponse(fmt.Sprintf("Batch too large: maximum %d lines are allowed", s.config.Config.Limits.MaxBatchLines)))
		return
	}
	s.state.mu.RLock()
	eventSchema := s.state.schema
	s.state.mu.RUnlock()
	result := ingestion.IngestLines(body.Lines, body.Service, eventSchema, s.store)
	writeJSON(w, http.StatusOK, result)
}

func (s *server) events(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	events := s.store.RecentEvents(store.EventFilters{
		EventType: r.URL.Query().Get("eventType"),
		Service:   r.URL.Query().Get("service"),
		Severity:  r.URL.Query().Get("severity"),
		Limit:     limit,
	})
	writeJSON(w, http.StatusOK, map[string]any{"events": events})
}

func (s *server) stats(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.store.Stats())
}

func (s *server) demoLoad(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	root, err := schema.ResolveProjectRoot()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorResponse("Could not locate project root"))
		return
	}
	raw, err := os.ReadFile(filepath.Join(root, "examples", "logs.txt"))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorResponse(err.Error()))
		return
	}
	lines := splitLines(string(raw))
	s.state.mu.RLock()
	eventSchema := s.state.schema
	s.state.mu.RUnlock()
	result := ingestion.IngestLines(lines, "", eventSchema, s.store)
	writeJSON(w, http.StatusOK, map[string]any{"processed": result.Processed, "stats": s.store.Stats(), "results": result.Results})
}

func (s *server) demoReset(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	s.store.Reset()
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "message": "Demo reset", "stats": s.store.Stats()})
}

func (s *server) sources(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, map[string]any{"sources": s.sourceRegistry.List(), "summary": s.sourceRegistry.Summary()})
	case http.MethodPost:
		var request sources.CreateRequest
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			writeJSON(w, http.StatusBadRequest, errorResponse("Invalid source create request"))
			return
		}
		source, err := s.sourceRegistry.Create(request)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, errorResponse(err.Error()))
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"source": source})
	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

func (s *server) sourceByID(w http.ResponseWriter, r *http.Request) {
	id, action := parseSourcePath(r.URL.Path)
	if id == "" {
		writeJSON(w, http.StatusNotFound, errorResponse("Source not found"))
		return
	}
	switch {
	case r.Method == http.MethodGet && action == "":
		source, ok := s.sourceRegistry.Get(id)
		if !ok {
			writeJSON(w, http.StatusNotFound, errorResponse("Source not found"))
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"source": source})
	case r.Method == http.MethodPost && action == "start":
		source, err := s.sourceRegistry.Start(id)
		if err != nil {
			writeJSON(w, statusFromSourceError(err), errorResponse(err.Error()))
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"source": source})
	case r.Method == http.MethodPost && action == "stop":
		source, err := s.sourceRegistry.Stop(id)
		if err != nil {
			writeJSON(w, statusFromSourceError(err), errorResponse(err.Error()))
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"source": source})
	case r.Method == http.MethodDelete && action == "":
		if err := s.sourceRegistry.Delete(id); err != nil {
			writeJSON(w, statusFromSourceError(err), errorResponse(err.Error()))
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "message": "Source deleted"})
	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

func (s *server) createConfiguredSources() error {
	for _, sourceConfig := range s.config.Config.Sources {
		configMap := map[string]any{
			"path":             sourceConfig.Config.Path,
			"start_at":         sourceConfig.Config.StartAt,
			"poll_interval_ms": sourceConfig.Config.PollIntervalMS,
		}
		_, err := s.sourceRegistry.Create(sources.CreateRequest{
			Name:    sourceConfig.Name,
			Type:    sources.SourceType(sourceConfig.Type),
			Service: sourceConfig.Service,
			Config:  configMap,
			Start:   sourceConfig.Enabled,
			Origin:  sources.OriginConfig,
		})
		if err != nil {
			return fmt.Errorf("could not create configured source %q: %w", sourceConfig.Name, err)
		}
	}
	return nil
}

func withCORS(next http.Handler, cors runtimeconfig.CORSConfig) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if cors.Enabled {
			origin := r.Header.Get("Origin")
			allowedOrigin := allowedCORSOrigin(origin, cors.AllowedOrigins)
			if allowedOrigin != "" {
				w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
				w.Header().Set("Vary", "Origin")
			}
			w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func allowedCORSOrigin(origin string, allowed []string) string {
	for _, candidate := range allowed {
		if candidate == "*" {
			if origin == "" {
				return "*"
			}
			return origin
		}
		if origin != "" && origin == candidate {
			return origin
		}
	}
	return ""
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func errorResponse(message string) map[string]any {
	return map[string]any{"ok": false, "message": message}
}

func splitLines(input string) []string {
	return strings.Split(strings.ReplaceAll(input, "\r\n", "\n"), "\n")
}

func parseSourcePath(path string) (string, string) {
	rest := strings.Trim(strings.TrimPrefix(path, "/api/sources/"), "/")
	if rest == "" || rest == path {
		return "", ""
	}
	parts := strings.Split(rest, "/")
	if len(parts) == 1 {
		return parts[0], ""
	}
	return parts[0], parts[1]
}

func statusFromSourceError(err error) int {
	if strings.Contains(err.Error(), "not found") {
		return http.StatusNotFound
	}
	return http.StatusBadRequest
}
