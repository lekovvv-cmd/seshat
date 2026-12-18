package runtimeapi

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unicode/utf8"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/buildinfo"
	runtimeconfig "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/config"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/ingestion"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/metrics"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schemaquality"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/sources"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

type schemaState struct {
	revision string
	previous *version
	mu       sync.RWMutex
	raw      string
	schema   schema.EventSchema
}

type server struct {
	stopping       chan struct{}
	state          *schemaState
	store          *store.EventStore
	sourceRegistry *sources.Registry
	config         runtimeconfig.Resolved
	security       *securityCounters
	startedAt      time.Time
}

type securityCounters struct {
	mu                sync.Mutex
	authFailures      map[string]int
	writeRejections   map[string]int
	requestRejections map[string]int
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
	runtime := handler.(*runtimeHandler)
	defer runtime.registry.Shutdown()
	srv := &http.Server{Addr: resolved.Config.Server.Listen, Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	done := make(chan error, 1)
	go func() { done <- srv.ListenAndServe() }()
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			if err := runtime.save(); err != nil {
				fmt.Fprintln(os.Stderr, "Checkpoint save failed. Check storage permissions and free space.")
			}
		case err := <-done:
			return err
		case <-ctx.Done():
			close(runtime.stopping)
			deadline, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			err := srv.Shutdown(deadline)
			runtime.registry.Shutdown()
			return errors.Join(err, runtime.save())
		}
	}
}

type runtimeHandler struct {
	path, lastRevision string
	events             *store.EventStore
	lastPositions      map[string]sources.Position
	http.Handler
	stopping chan struct{}
	registry *sources.Registry
}

func NewHandler(schemaPath string) (http.Handler, error) {
	resolved, err := runtimeconfig.LoadWithOverrides(runtimeconfig.Overrides{SchemaPath: schemaPath})
	if err != nil {
		return nil, err
	}
	return NewHandlerWithConfig(resolved)
}

func NewHandlerWithConfig(resolved runtimeconfig.Resolved) (http.Handler, error) {
	runtimeconfig.Normalize(&resolved.Config)
	if issues := runtimeconfig.Validate(resolved.Config); len(issues) > 0 {
		return nil, fmt.Errorf("config validation failed: %s", formatValidationIssues(issues))
	}
	loaded, err := schema.LoadSchemaFromFile(resolved.Config.Schema.Path)
	if err != nil {
		return nil, err
	}
	eventStore := store.NewEventStoreWithRetention(resolved.Config.Storage.Retention.SemanticEvents)
	positions, err := restore(resolved.Config.Storage.CheckpointPath, eventStore)
	if err != nil {
		return nil, err
	}
	s := &server{
		stopping: make(chan struct{}),
		state: &schemaState{revision: rand.Text(),
			raw:    loaded.RawYAML,
			schema: loaded.Schema,
		},
		store:     eventStore,
		config:    resolved,
		security:  newSecurityCounters(),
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
	}, sources.RegistryOptions{Positions: positions,
		FileRoots:       append([]string{}, resolved.Config.Security.FileRoots...),
		MinPollInterval: time.Duration(resolved.Config.Limits.SourcePollIntervalMinMS) * time.Millisecond,
		MaxPollInterval: time.Duration(resolved.Config.Limits.SourcePollIntervalMaxMS) * time.Millisecond,
		MaxLineBytes:    resolved.Config.Limits.MaxLineBytes,
	})
	if err := s.createConfiguredSources(); err != nil {
		s.sourceRegistry.Shutdown()
		return nil, err
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/health", s.health)
	if resolved.Config.Metrics.Enabled {
		mux.HandleFunc(resolved.Config.Metrics.Path, s.metrics)
	}
	mux.HandleFunc("/api/config", s.configStatus)
	mux.HandleFunc("/api/runtime/config", s.configStatus)
	mux.HandleFunc("/api/security/status", s.securityStatus)
	mux.HandleFunc("/api/schema", s.schemaHandler)
	mux.HandleFunc("/api/schema/raw", s.schemaRaw)
	mux.HandleFunc("/api/schema/revision", s.revision)
	mux.HandleFunc("/api/schema/rollback", s.rollback)
	mux.HandleFunc("/api/schema/compare", s.compare)
	mux.HandleFunc("/api/schema/quality", s.schemaQuality)
	mux.HandleFunc("/api/classify", s.classify)
	mux.HandleFunc("/api/evaluate", s.classify)
	mux.HandleFunc("/api/verification/", s.verification)
	mux.HandleFunc("/api/ingest", s.ingest)
	mux.HandleFunc("/api/events", s.events)
	mux.HandleFunc("/api/events/stream", s.changes)
	mux.HandleFunc("/api/unknowns", s.unknowns)
	mux.HandleFunc("/api/stats", s.stats)
	mux.HandleFunc("/api/demo/load", s.demoLoad)
	mux.HandleFunc("/api/demo/reset", s.demoReset)
	mux.HandleFunc("/api/sources", s.sources)
	mux.HandleFunc("/api/sources/", s.sourceByID)
	return &runtimeHandler{Handler: s.withHTTPPolicy(mux), stopping: s.stopping, registry: s.sourceRegistry, path: resolved.Config.Storage.CheckpointPath, events: s.store}, nil
}

func (s *server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":  "ok",
		"service": "seshat-core-go",
		"version": buildinfo.Version,
		"mode":    "default",
		"sources": s.sourceRegistry.Summary(),
		"config":  runtimeconfig.SafeStatus(s.config).Source,
	})
}

func (s *server) metrics(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(metrics.Render(s.store.MetricsSnapshot(), s.sourceRegistry.MetricsSnapshot(), metrics.ConfigSnapshotFromResolved(s.config), s.securitySnapshot(), s.startedAt)))
}

func (s *server) configStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	writeJSON(w, http.StatusOK, runtimeconfig.SafeStatus(s.config))
}

func (s *server) securityStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	status := runtimeconfig.SafeStatus(s.config)
	writeJSON(w, http.StatusOK, map[string]any{
		"mode":                       status.Security.Mode,
		"ui_mode":                    status.Security.UIMode,
		"read_only":                  status.Security.ReadOnly,
		"admin":                      status.Security.Admin,
		"write_api_protected":        status.Security.WriteAPIProtected,
		"ingest_token_enabled":       status.Security.IngestTokenEnabled,
		"ingest_token_env":           status.Security.IngestTokenEnv,
		"ingest_token_value_set":     status.Security.IngestTokenValueSet,
		"cors_enabled":               status.Security.CORSEnabled,
		"cors_allowed_origins_count": status.Security.CORSAllowedOrigins,
		"limits":                     status.Limits,
		"warnings":                   status.Warnings,
	})
}

func (s *server) schemaHandler(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		s.state.mu.RLock()
		eventSchema := s.state.schema
		s.state.mu.RUnlock()
		writeJSON(w, http.StatusOK, eventSchema)
	case http.MethodPut:
		s.changeSchema(w, r, false)
	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}

func (s *server) schemaRaw(w http.ResponseWriter, r *http.Request) {
	s.state.mu.RLock()
	raw := s.state.raw
	s.state.mu.RUnlock()
	w.Header().Set("Content-Type", "text/yaml")
	_, _ = io.WriteString(w, raw)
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
	dryRun := r.URL.Path == "/api/evaluate"
	if !dryRun && !s.authorizeWrite(w, r) {
		return
	}
	var body struct {
		LogLine string `json:"logLine"`
		Service string `json:"service"`
	}
	if !s.decodeJSON(w, r, &body) {
		return
	}
	if body.LogLine == "" {
		writeSafeError(w, http.StatusBadRequest, "invalid_request", "logLine is required")
		return
	}
	if len(body.LogLine) > s.config.Config.Limits.MaxLineBytes {
		s.recordRequestRejection("line_too_long")
		writeSafeError(w, http.StatusRequestEntityTooLarge, "line_too_long", "log line exceeds configured limit")
		return
	}
	s.state.mu.RLock()
	eventSchema := s.state.schema
	s.state.mu.RUnlock()
	target := s.store
	if dryRun {
		target = nil
	}
	output, ok := ingestion.ProcessLine(body.LogLine, body.Service, eventSchema, target)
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
	if !s.authorizeWrite(w, r) {
		return
	}
	var body struct {
		Service string   `json:"service"`
		Lines   []string `json:"lines"`
	}
	if !s.decodeJSON(w, r, &body) {
		return
	}
	if len(body.Lines) == 0 {
		writeSafeError(w, http.StatusBadRequest, "invalid_request", "ingest request requires at least one line")
		return
	}
	if len(body.Lines) > s.config.Config.Limits.MaxBatchLines {
		s.recordRequestRejection("batch_too_large")
		writeSafeError(w, http.StatusRequestEntityTooLarge, "batch_too_large", fmt.Sprintf("batch exceeds configured limit of %d lines", s.config.Config.Limits.MaxBatchLines))
		return
	}
	if tooLongLine(body.Lines, s.config.Config.Limits.MaxLineBytes) {
		s.recordRequestRejection("line_too_long")
		writeSafeError(w, http.StatusRequestEntityTooLarge, "line_too_long", "one or more log lines exceed configured limit")
		return
	}
	s.state.mu.RLock()
	eventSchema := s.state.schema
	s.state.mu.RUnlock()
	result := ingestion.IngestLines(body.Lines, body.Service, eventSchema, s.store)
	writeJSON(w, http.StatusOK, result)
}

func (s *server) events(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	v := r.URL.Query()
	limit, _ := strconv.Atoi(v.Get("limit"))
	q := store.Query{EventFilters: store.EventFilters{EventType: v.Get("eventType"), Service: v.Get("service"), Severity: v.Get("severity"), Limit: limit}, Text: v.Get("q"), Snapshot: v.Get("snapshot"), Ascending: v.Get("order") == "asc", Recent: v.Get("scope") == "recent"}
	invalid := func() { writeSafeError(w, 400, "invalid_query", "Invalid event query or cursor") }
	if cursor := v.Get("cursor"); cursor != "" {
		snapshot, offset, ok := strings.Cut(cursor, ":")
		n, err := strconv.Atoi(offset)
		if !ok || snapshot == "" || err != nil || n < 0 || q.Snapshot != "" && q.Snapshot != snapshot {
			invalid()
			return
		}
		q.Snapshot = snapshot
		q.Offset = n
	}
	for key, dst := range map[string]*time.Time{"from": &q.From, "until": &q.Until} {
		if raw := v.Get(key); raw != "" {
			t, err := time.Parse(time.RFC3339Nano, raw)
			if err != nil {
				invalid()
				return
			}
			*dst = t
		}
	}
	if raw := v.Get("minutes"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 0 || n > 5256000 || !q.From.IsZero() {
			invalid()
			return
		}
		q.Minutes = n
	}
	if !q.Until.IsZero() && q.Until.Before(q.From) {
		invalid()
		return
	}
	page, err := s.store.Query(q)
	if err != nil {
		writeSafeError(w, 409, "snapshot_expired", err.Error())
		return
	}
	writeJSON(w, 200, page)
}

func (s *server) stats(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.store.Stats())
}

func (s *server) demoLoad(w http.ResponseWriter, r *http.Request) {
	if s.config.Config.Security.DisableDemo {
		writeSafeError(w, 403, "demo_disabled", "Demo actions disabled")
		return
	}
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	if !s.authorizeWrite(w, r) {
		return
	}
	root, err := schema.ResolveProjectRoot()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorResponse("Could not locate project root"))
		return
	}
	raw, err := os.ReadFile(filepath.Join(root, "examples", "logs.txt"))
	if err != nil {
		writeSafeError(w, http.StatusInternalServerError, "demo_logs_unavailable", "could not read demo logs")
		return
	}
	lines := splitLines(string(raw))
	if len(lines) > s.config.Config.Limits.MaxBatchLines {
		s.recordRequestRejection("batch_too_large")
		writeSafeError(w, http.StatusRequestEntityTooLarge, "batch_too_large", fmt.Sprintf("demo log batch exceeds configured limit of %d lines", s.config.Config.Limits.MaxBatchLines))
		return
	}
	if tooLongLine(lines, s.config.Config.Limits.MaxLineBytes) {
		s.recordRequestRejection("line_too_long")
		writeSafeError(w, http.StatusRequestEntityTooLarge, "line_too_long", "demo log line exceeds configured limit")
		return
	}
	s.state.mu.RLock()
	eventSchema := s.state.schema
	s.state.mu.RUnlock()
	result := ingestion.IngestLines(lines, "", eventSchema, s.store)
	writeJSON(w, http.StatusOK, map[string]any{"processed": result.Processed, "stats": s.store.Stats(), "results": result.Results})
}

func (s *server) demoReset(w http.ResponseWriter, r *http.Request) {
	if s.config.Config.Security.DisableDemo {
		writeSafeError(w, 403, "demo_disabled", "Demo actions disabled")
		return
	}
	if r.Method != http.MethodPost {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	if !s.authorizeWrite(w, r) {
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
		if !s.authorizeWrite(w, r) {
			return
		}
		var request sources.CreateRequest
		if !s.decodeJSON(w, r, &request) {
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
		if !s.authorizeWrite(w, r) {
			return
		}
		source, err := s.sourceRegistry.Start(id)
		if err != nil {
			writeJSON(w, statusFromSourceError(err), errorResponse(err.Error()))
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"source": source})
	case r.Method == http.MethodPost && action == "stop":
		if !s.authorizeWrite(w, r) {
			return
		}
		source, err := s.sourceRegistry.Stop(id)
		if err != nil {
			writeJSON(w, statusFromSourceError(err), errorResponse(err.Error()))
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"source": source})
	case r.Method == http.MethodDelete && action == "":
		if !s.authorizeWrite(w, r) {
			return
		}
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

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func errorResponse(message string) map[string]any {
	return map[string]any{"ok": false, "message": message}
}

func writeSafeError(w http.ResponseWriter, status int, code string, message string) {
	writeJSON(w, status, map[string]any{
		"ok":      false,
		"message": message,
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})
}

func newSecurityCounters() *securityCounters {
	return &securityCounters{
		authFailures:      map[string]int{},
		writeRejections:   map[string]int{},
		requestRejections: map[string]int{},
	}
}

func (s *server) authorizeWrite(w http.ResponseWriter, r *http.Request) bool {
	mode := s.config.Config.Security.UI.Mode
	if mode == runtimeconfig.UIModeReadOnly {
		s.recordWriteRejection("read_only")
		writeSafeError(w, http.StatusForbidden, "read_only", "runtime is in read-only mode")
		return false
	}
	if !s.config.Config.Security.IngestToken.Enabled {
		return true
	}
	expected := os.Getenv(s.config.Config.Security.IngestToken.Env)
	provided, ok := tokenFromRequest(r)
	if !ok {
		s.recordAuthFailure("missing_token")
		writeSafeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return false
	}
	if !constantTimeTokenEqual(provided, expected) {
		s.recordAuthFailure("invalid_token")
		writeSafeError(w, http.StatusForbidden, "forbidden", "invalid authentication token")
		return false
	}
	return true
}

func tokenFromRequest(r *http.Request) (string, bool) {
	if header := strings.TrimSpace(r.Header.Get("Authorization")); header != "" {
		prefix := "Bearer "
		if len(header) > len(prefix) && strings.EqualFold(header[:len(prefix)], prefix) {
			token := strings.TrimSpace(header[len(prefix):])
			return token, token != ""
		}
		return "", false
	}
	token := strings.TrimSpace(r.Header.Get("X-Seshat-Token"))
	return token, token != ""
}

func constantTimeTokenEqual(provided string, expected string) bool {
	if expected == "" || provided == "" {
		return false
	}
	if len(provided) != len(expected) {
		subtle.ConstantTimeCompare([]byte(provided), []byte(provided))
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) == 1
}

func (s *server) decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	limit := int64(s.config.Config.Limits.MaxRequestBytes)
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	// Read through EOF so the limit also covers trailing bytes on chunked requests.
	body, err := io.ReadAll(r.Body)
	if err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			s.recordRequestRejection("request_too_large")
			writeSafeError(w, http.StatusRequestEntityTooLarge, "request_too_large", "request body exceeds configured limit")
			return false
		}
		writeSafeError(w, http.StatusBadRequest, "invalid_json", "could not read request body")
		return false
	}
	if len(body) == 0 {
		writeSafeError(w, http.StatusBadRequest, "invalid_json", "request body is required")
		return false
	}
	if !utf8.Valid(body) || json.Unmarshal(body, target) != nil {
		writeSafeError(w, http.StatusBadRequest, "invalid_json", "request body must be valid JSON")
		return false
	}
	return true
}

func (s *server) withHTTPPolicy(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		if r.URL.Path == "/api/runtime/config" || r.URL.Path == "/api/config" || r.URL.Path == "/api/security/status" {
			w.Header().Set("Cache-Control", "no-store")
		}
		if !s.applyCORS(w, r) {
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *server) applyCORS(w http.ResponseWriter, r *http.Request) bool {
	cors := s.config.Config.Server.CORS
	origin := r.Header.Get("Origin")
	if !cors.Enabled {
		return true
	}
	if origin == "" {
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return false
		}
		return true
	}
	allowedOrigin := allowedCORSOrigin(origin, cors.AllowedOrigins)
	if allowedOrigin == "" {
		s.recordRequestRejection("cors_origin_denied")
		writeSafeError(w, http.StatusForbidden, "cors_origin_denied", "origin is not allowed")
		return false
	}
	w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
	w.Header().Set("Vary", "Origin")
	w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Seshat-Token")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return false
	}
	return true
}

func allowedCORSOrigin(origin string, allowed []string) string {
	for _, candidate := range allowed {
		if candidate == "*" {
			return origin
		}
		if origin == candidate {
			return origin
		}
	}
	return ""
}

func (s *server) recordAuthFailure(reason string) {
	s.security.mu.Lock()
	defer s.security.mu.Unlock()
	s.security.authFailures[safeReason(reason)]++
}

func (s *server) recordWriteRejection(reason string) {
	s.security.mu.Lock()
	defer s.security.mu.Unlock()
	s.security.writeRejections[safeReason(reason)]++
}

func (s *server) recordRequestRejection(reason string) {
	s.security.mu.Lock()
	defer s.security.mu.Unlock()
	s.security.requestRejections[safeReason(reason)]++
}

func (s *server) securitySnapshot() metrics.SecuritySnapshot {
	s.security.mu.Lock()
	defer s.security.mu.Unlock()
	return metrics.SecuritySnapshot{
		Mode:              s.config.Config.Security.UI.Mode,
		AuthFailures:      cloneIntMap(s.security.authFailures),
		WriteRejections:   cloneIntMap(s.security.writeRejections),
		RequestRejections: cloneIntMap(s.security.requestRejections),
	}
}

func cloneIntMap(input map[string]int) map[string]int {
	out := map[string]int{}
	for key, value := range input {
		out[key] = value
	}
	return out
}

func safeReason(input string) string {
	value := strings.ToLower(strings.TrimSpace(input))
	if value == "" {
		return "unknown"
	}
	builder := strings.Builder{}
	for _, ch := range value {
		if (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch == '_' {
			builder.WriteRune(ch)
		} else if builder.Len() == 0 || builder.String()[builder.Len()-1] != '_' {
			builder.WriteRune('_')
		}
		if builder.Len() >= 64 {
			break
		}
	}
	return strings.Trim(builder.String(), "_")
}

func tooLongLine(lines []string, maxBytes int) bool {
	for _, line := range lines {
		if len(line) > maxBytes {
			return true
		}
	}
	return false
}

func formatValidationIssues(issues []runtimeconfig.ValidationIssue) string {
	messages := make([]string, 0, len(issues))
	for _, issue := range issues {
		if issue.Path == "" {
			messages = append(messages, issue.Message)
		} else {
			messages = append(messages, issue.Path+": "+issue.Message)
		}
	}
	return strings.Join(messages, "; ")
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
