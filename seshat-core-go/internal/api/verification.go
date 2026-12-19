package runtimeapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"sync"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/verify"
)

// Shared embedded inputs are immutable. Each request works with its own
// library value and copies the scenario slice before changing it.
var verificationLibrary = sync.OnceValues(func() (verify.Library, error) {
	return verify.LoadLibrary("", "")
})

func (s *server) verification(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	mode := strings.TrimPrefix(r.URL.Path, "/api/verification/")
	switch mode {
	case "library", "quickstart":
		if r.Method != http.MethodGet {
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
	case "score", "gate", "draft":
		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
	default:
		http.NotFound(w, r)
		return
	}
	lib, err := verificationLibrary()
	if err != nil {
		writeSafeError(w, 500, "library_error", "embedded library unavailable")
		return
	}
	if mode == "library" {
		writeJSON(w, 200, lib.Catalog())
		return
	}
	if mode == "quickstart" {
		step := r.URL.Query().Get("step")
		if step != "broken" && step != "restored" {
			writeSafeError(w, 400, "invalid_step", "choose broken or restored")
			return
		}
		report, err := lib.Quickstart(step)
		if err != nil {
			writeSafeError(w, 500, "quickstart_error", "unexpected rehearsal result")
			return
		}
		writeJSON(w, 200, report)
		return
	}
	var raw json.RawMessage
	if !s.decodeJSON(w, r, &raw) {
		return
	}
	s.state.mu.RLock()
	runtime := s.state.schema
	s.state.mu.RUnlock()
	limits := s.config.Config.Limits
	var result any
	if mode == "draft" {
		result, err = lib.Preview(raw, runtime, limits.MaxLineBytes, limits.MaxBatchLines)
	} else {
		result, err = lib.ConsoleRun(mode, raw, runtime, limits.MaxLineBytes, limits.MaxBatchLines)
	}
	if err != nil {
		writeSafeError(w, 400, "invalid_verification", err.Error())
		return
	}
	writeJSON(w, 200, result)
}
