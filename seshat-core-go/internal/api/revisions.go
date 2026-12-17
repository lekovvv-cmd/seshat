package runtimeapi

import (
	"crypto/rand"
	"net/http"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schemaquality"
)

type version struct {
	Revision    string             `json:"revision"`
	Raw         string             `json:"yaml"`
	Schema      schema.EventSchema `json:"schema"`
	CanRollback bool               `json:"canRollback"`
}

func (s *schemaState) currentLocked() version {
	return version{Revision: s.revision, Raw: s.raw, Schema: s.schema, CanRollback: s.previous != nil}
}

func (s *schemaState) current() version {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.currentLocked()
}

func (s *server) revision(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodGet {
		w.WriteHeader(405)
		return
	}
	writeJSON(w, 200, s.state.current())
}

func stale(w http.ResponseWriter) {
	writeSafeError(w, 409, "stale_revision", "The active schema changed. Download your draft before refreshing.")
}

func (s *server) changeSchema(w http.ResponseWriter, r *http.Request, rollback bool) {
	if !s.authorizeWrite(w, r) {
		return
	}
	var body struct{ YAML, Revision string }
	if !s.decodeJSON(w, r, &body) {
		return
	}
	if body.Revision == "" {
		writeSafeError(w, 428, "revision_required", "Load the active schema revision first")
		return
	}
	var parsed schema.EventSchema
	if !rollback {
		var err error
		parsed, err = schema.ParseEventSchemaFromYAML(body.YAML)
		if err != nil || !schemaquality.LintSchemaRaw(body.YAML).OK {
			writeSafeError(w, 400, "invalid_schema", "Schema validation or lint failed. Compare the draft to inspect issues.")
			return
		}
	}
	state := s.state
	state.mu.Lock()
	if body.Revision != state.revision {
		state.mu.Unlock()
		stale(w)
		return
	}
	if rollback {
		if state.previous == nil {
			state.mu.Unlock()
			writeSafeError(w, 409, "no_history", "No previous schema")
			return
		}
		body.YAML, parsed = state.previous.Raw, state.previous.Schema
	}
	previous := state.currentLocked()
	state.previous = &previous
	state.raw, state.schema, state.revision = body.YAML, parsed, rand.Text()
	current := state.currentLocked()
	state.mu.Unlock()
	writeJSON(w, 200, struct {
		version
		OK      bool   `json:"ok"`
		Message string `json:"message"`
	}{current, true, "Schema updated"})
}

func (s *server) rollback(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(405)
		return
	}
	s.changeSchema(w, r, true)
}

type comparison struct {
	Example string `json:"example"`
	Active  string `json:"active"`
	Draft   string `json:"draft"`
}

func (s *server) compare(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.WriteHeader(405)
		return
	}
	var body struct {
		YAML, Revision string
		Lines          []string
	}
	if !s.decodeJSON(w, r, &body) {
		return
	}
	current := s.state.current()
	if body.Revision != current.Revision {
		stale(w)
		return
	}
	lint := schemaquality.LintSchemaRaw(body.YAML)
	rows := []comparison{}
	if lint.OK {
		draft, err := schema.ParseEventSchemaFromYAML(body.YAML)
		if err != nil {
			writeSafeError(w, 400, "invalid_schema", "Invalid draft")
			return
		}
		lines := body.Lines
		if len(lines) == 0 {
			seen := map[string]bool{}
			for _, candidate := range []schema.EventSchema{current.Schema, draft} {
				for _, event := range candidate.Events {
					if event.Examples == nil {
						continue
					}
					for _, examples := range [][]string{event.Examples.Positive, event.Examples.Negative} {
						for _, line := range examples {
							if !seen[line] {
								lines = append(lines, line)
								seen[line] = true
							}
						}
					}
				}
			}
		}
		limits := s.config.Config.Limits
		if len(lines) > limits.MaxBatchLines || tooLongLine(lines, limits.MaxLineBytes) {
			writeSafeError(w, 413, "fixture_limit", "Comparison exceeds batch or line limit")
			return
		}
		for _, line := range lines {
			if r.Context().Err() != nil {
				return
			}
			a := classifier.Classify(line, "", current.Schema).Result
			b := classifier.Classify(line, "", draft).Result
			rows = append(rows, comparison{a.OriginalLogPreview, a.EventType, b.EventType})
		}
	}
	writeJSON(w, 200, map[string]any{"revision": current.Revision, "lint": lint, "rows": rows})
}
