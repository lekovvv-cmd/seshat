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

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/ingestion"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/metrics"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schemaquality"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

type schemaState struct {
	mu     sync.RWMutex
	raw    string
	schema schema.EventSchema
}

type server struct {
	state     *schemaState
	store     *store.EventStore
	startedAt time.Time
}

func Serve(addr string, schemaPath string) error {
	handler, err := NewHandler(schemaPath)
	if err != nil {
		return err
	}
	fmt.Printf("Seshat Go runtime listening on %s\n", addr)
	return http.ListenAndServe(addr, handler)
}

func NewHandler(schemaPath string) (http.Handler, error) {
	loaded, err := schema.LoadSchemaFromFile(schemaPath)
	if err != nil {
		return nil, err
	}
	s := &server{
		state: &schemaState{
			raw:    loaded.RawYAML,
			schema: loaded.Schema,
		},
		store:     store.NewEventStore(),
		startedAt: time.Now(),
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/health", s.health)
	mux.HandleFunc("/metrics", s.metrics)
	mux.HandleFunc("/api/schema", s.schemaHandler)
	mux.HandleFunc("/api/schema/raw", s.schemaRaw)
	mux.HandleFunc("/api/schema/quality", s.schemaQuality)
	mux.HandleFunc("/api/classify", s.classify)
	mux.HandleFunc("/api/ingest", s.ingest)
	mux.HandleFunc("/api/events", s.events)
	mux.HandleFunc("/api/stats", s.stats)
	mux.HandleFunc("/api/demo/load", s.demoLoad)
	mux.HandleFunc("/api/demo/reset", s.demoReset)
	return withCORS(mux), nil
}

func (s *server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{
		"status":  "ok",
		"service": "seshat-core-go",
		"version": "0.9.0",
		"mode":    "default",
	})
}

func (s *server) metrics(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(metrics.Render(s.store.MetricsSnapshot(), s.startedAt)))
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
	output := classifier.Classify(body.LogLine, body.Service, eventSchema)
	s.store.RecordEvent(output.Result, output.RedactionCounts)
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
	if len(body.Lines) > 1000 {
		writeJSON(w, http.StatusBadRequest, errorResponse("Batch too large: maximum 1000 lines are allowed"))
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

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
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
