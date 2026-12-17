package runtimeapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	runtimeconfig "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/config"
)

func TestMetricsConfiguration(t *testing.T) {
	for _, enabled := range []bool{false, true} {
		handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
			cfg.Metrics.Enabled = enabled
			cfg.Metrics.Path = "/ops/prom"
		})
		for _, path := range []string{"/metrics", "/ops/prom"} {
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
			want := http.StatusNotFound
			if enabled && path == "/ops/prom" {
				want = http.StatusOK
			}
			if w.Code != want {
				t.Fatalf("GET %s with enabled=%v: got %d, want %d", path, enabled, w.Code, want)
			}
		}
		getJSONForTest(t, handler, "/api/stats", http.StatusOK)
	}
}

func TestConfiguredHistoryRetention(t *testing.T) {
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Storage.Retention.SemanticEvents = 2
	})
	storage := getJSONForTest(t, handler, "/api/runtime/config", http.StatusOK)["storage"].(map[string]any)
	if storage["retention"].(map[string]any)["semantic_events"] != float64(2) {
		t.Fatalf("incorrect retention in runtime config: %+v", storage)
	}
	postJSONForTest(t, handler, "/api/ingest", map[string]any{"lines": []string{"one", "two", "three"}}, http.StatusOK)
	events := getJSONForTest(t, handler, "/api/events", http.StatusOK)["events"].([]any)
	if len(events) != 2 || events[0].(map[string]any)["sanitizedLog"] != "three" || events[1].(map[string]any)["sanitizedLog"] != "two" {
		t.Fatalf("expected the two newest events, got %d", len(events))
	}
	if total := getJSONForTest(t, handler, "/api/stats", http.StatusOK)["totalProcessed"]; total != float64(3) {
		t.Fatalf("eviction must not change totals, got %v", total)
	}
}

func TestRequireSingleJSONBodyWithinLimit(t *testing.T) {
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Limits.MaxRequestBytes = 1024
		cfg.Limits.MaxLineBytes = 512
	})
	const valid = `{"lines":["one"]}`
	for _, tt := range []struct {
		tail string
		want int
	}{
		{" {}", http.StatusBadRequest},
		{" null", http.StatusBadRequest},
		{" junk", http.StatusBadRequest},
		{strings.Repeat(" ", 1025-len(valid)), http.StatusRequestEntityTooLarge},
		{strings.Repeat(" ", 1024-len(valid)), http.StatusOK},
	} {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/api/ingest", strings.NewReader(valid+tt.tail))
		req.ContentLength = -1
		handler.ServeHTTP(w, req)
		if w.Code != tt.want {
			t.Errorf("suffix of length %d: got %d, want %d", len(tt.tail), w.Code, tt.want)
		}
	}
	if total := getJSONForTest(t, handler, "/api/stats", http.StatusOK)["totalProcessed"]; total != float64(1) {
		t.Fatalf("only the valid batch should be recorded, got %v", total)
	}
}

func TestSourcesAPIResponseShapeAndLifecycle(t *testing.T) {
	root := t.TempDir()
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Security.FileRoots = []string{root} })
	logPath := filepath.Join(root, "app.log")
	if err := os.WriteFile(logPath, []byte(""), 0o600); err != nil {
		t.Fatal(err)
	}

	createPayload := map[string]any{
		"name":    "local-app-log",
		"type":    "file_tail",
		"service": "billing",
		"config": map[string]any{
			"path":             logPath,
			"start_at":         "end",
			"poll_interval_ms": 250,
		},
		"start": false,
	}
	createResponse := postJSONForTest(t, handler, "/api/sources", createPayload, http.StatusCreated)
	source := createResponse["source"].(map[string]any)
	id := source["id"].(string)
	if source["status"] != "configured" || source["type"] != "file_tail" {
		t.Fatalf("unexpected source response: %+v", source)
	}
	if _, ok := source["counters"].(map[string]any); !ok {
		t.Fatalf("expected counters in source response: %+v", source)
	}

	postJSONForTest(t, handler, "/api/sources/"+id+"/start", map[string]any{}, http.StatusOK)
	waitForAPIStatus(t, handler, id, "running")
	appendTestLine(t, logPath, "[billing] ERROR payment failed: provider timeout for order_id=928312\n")
	waitForAPICounter(t, handler, id, "lines_processed", 1)
	postJSONForTest(t, handler, "/api/sources/"+id+"/stop", map[string]any{}, http.StatusOK)
	waitForAPIStatus(t, handler, id, "stopped")
}

func TestSourcesAPIMissingFileDegraded(t *testing.T) {
	root := t.TempDir()
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Security.FileRoots = []string{root} })
	createPayload := map[string]any{
		"name": "missing",
		"type": "file_tail",
		"config": map[string]any{
			"path":             filepath.Join(root, "missing.log"),
			"start_at":         "end",
			"poll_interval_ms": 250,
		},
		"start": true,
	}
	createResponse := postJSONForTest(t, handler, "/api/sources", createPayload, http.StatusCreated)
	source := createResponse["source"].(map[string]any)
	id := source["id"].(string)
	waitForAPIStatus(t, handler, id, "degraded")
}

func TestManualIngestStillWorks(t *testing.T) {
	handler, err := NewHandler("")
	if err != nil {
		t.Fatal(err)
	}
	payload := map[string]any{
		"service": "billing",
		"lines": []string{
			"[billing] ERROR payment failed: provider timeout for order_id=928312",
			"[worker] INFO nightly job completed successfully",
		},
	}
	response := postJSONForTest(t, handler, "/api/ingest", payload, http.StatusOK)
	if response["processed"].(float64) != 2 {
		t.Fatalf("expected processed=2, got %+v", response)
	}
}

func TestMetricsExposeSourceMetricsWithSafeLabels(t *testing.T) {
	root := t.TempDir()
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Security.FileRoots = []string{root} })
	logPath := filepath.Join(root, "app.log")
	if err := os.WriteFile(logPath, []byte(""), 0o600); err != nil {
		t.Fatal(err)
	}
	createPayload := map[string]any{
		"name":    "local-app-log",
		"type":    "file_tail",
		"service": "billing",
		"config": map[string]any{
			"path":             logPath,
			"start_at":         "end",
			"poll_interval_ms": 250,
		},
		"start": true,
	}
	response := postJSONForTest(t, handler, "/api/sources", createPayload, http.StatusCreated)
	id := response["source"].(map[string]any)["id"].(string)
	waitForAPIStatus(t, handler, id, "running")
	appendTestLine(t, logPath, "[billing] ERROR payment failed: provider timeout for order_id=928312\n")
	waitForAPICounter(t, handler, id, "lines_processed", 1)

	request := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	text := recorder.Body.String()
	required := []string{
		"seshat_sources_total",
		"seshat_source_lines_read_total",
		"seshat_source_lines_processed_total",
		"seshat_source_running",
	}
	for _, name := range required {
		if !bytes.Contains([]byte(text), []byte(name)) {
			t.Fatalf("expected metric %s in:\n%s", name, text)
		}
	}
	forbidden := []string{"source_id=", "source_name=", "file_path=", "path=", "raw_error=", "raw_line="}
	for _, label := range forbidden {
		if bytes.Contains([]byte(text), []byte(label)) {
			t.Fatalf("forbidden label %s in metrics:\n%s", label, text)
		}
	}
}

func TestConfigStatusAPIResponseShapeHidesSecrets(t *testing.T) {
	t.Setenv("SESHAT_INGEST_TOKEN", "secret-token-value")
	resolved := runtimeconfig.Resolved{
		Config:   runtimeconfig.DefaultConfig(),
		Source:   runtimeconfig.ConfigSource{Path: "seshat.yaml", Loaded: false, Explicit: false},
		LoadedAt: time.Now(),
	}
	resolved.Config.Security.IngestToken.Enabled = true
	handler, err := NewHandlerWithConfig(resolved)
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/api/config", "/api/runtime/config"} {
		response := getJSONForTest(t, handler, path, http.StatusOK)
		security := response["security"].(map[string]any)
		if security["ingest_token_value_set"] != true {
			t.Fatalf("expected token value set in status for %s: %+v", path, security)
		}
		raw, _ := json.Marshal(response)
		if bytes.Contains(raw, []byte("secret-token-value")) {
			t.Fatalf("config status leaked secret from %s: %s", path, raw)
		}
	}
}

func TestConfigDrivenFileTailSourceAppearsAndIngests(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "configured.log")
	if err := os.WriteFile(logPath, []byte(""), 0o600); err != nil {
		t.Fatal(err)
	}
	resolved := runtimeconfig.Resolved{
		Config:   runtimeconfig.DefaultConfig(),
		Source:   runtimeconfig.ConfigSource{Path: "test", Loaded: true, Explicit: true},
		LoadedAt: time.Now(),
	}
	resolved.Config.Security.FileRoots = []string{filepath.Dir(logPath)}
	resolved.Config.Sources = []runtimeconfig.SourceConfig{
		{
			Name:    "configured-tail",
			Type:    "file_tail",
			Service: "billing",
			Enabled: true,
			Config: runtimeconfig.FileTailSourceConfig{
				Path:           logPath,
				StartAt:        "end",
				PollIntervalMS: 250,
			},
		},
	}
	handler, err := NewHandlerWithConfig(resolved)
	if err != nil {
		t.Fatal(err)
	}
	sourcesResponse := getJSONForTest(t, handler, "/api/sources", http.StatusOK)
	items := sourcesResponse["sources"].([]any)
	if len(items) != 1 {
		t.Fatalf("expected one source, got %+v", sourcesResponse)
	}
	source := items[0].(map[string]any)
	if source["origin"] != "config" {
		t.Fatalf("expected config origin, got %+v", source)
	}
	id := source["id"].(string)
	waitForAPIStatus(t, handler, id, "running")
	appendTestLine(t, logPath, "[billing] ERROR payment failed: provider timeout for order_id=928312\n")
	waitForAPICounter(t, handler, id, "lines_processed", 1)

	deleteRequest := httptest.NewRequest(http.MethodDelete, "/api/sources/"+id, nil)
	deleteRecorder := httptest.NewRecorder()
	handler.ServeHTTP(deleteRecorder, deleteRequest)
	if deleteRecorder.Code != http.StatusBadRequest {
		t.Fatalf("expected config-managed source delete to fail, got %d", deleteRecorder.Code)
	}
}

func TestDisabledConfigSourceStaysConfigured(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "disabled.log")
	resolved := runtimeconfig.Resolved{
		Config:   runtimeconfig.DefaultConfig(),
		Source:   runtimeconfig.ConfigSource{Path: "test", Loaded: true, Explicit: true},
		LoadedAt: time.Now(),
	}
	resolved.Config.Security.FileRoots = []string{filepath.Dir(logPath)}
	resolved.Config.Sources = []runtimeconfig.SourceConfig{
		{
			Name:    "disabled-tail",
			Type:    "file_tail",
			Enabled: false,
			Config: runtimeconfig.FileTailSourceConfig{
				Path:           logPath,
				StartAt:        "end",
				PollIntervalMS: 250,
			},
		},
	}
	handler, err := NewHandlerWithConfig(resolved)
	if err != nil {
		t.Fatal(err)
	}
	sourcesResponse := getJSONForTest(t, handler, "/api/sources", http.StatusOK)
	items := sourcesResponse["sources"].([]any)
	source := items[0].(map[string]any)
	if source["status"] != "configured" {
		t.Fatalf("expected disabled config source configured, got %+v", source)
	}
}

func TestTokenProtectedEndpointRequiresAndAcceptsTokens(t *testing.T) {
	t.Setenv("SESHAT_INGEST_TOKEN", "stage-four-token")
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Security.IngestToken.Enabled = true
	})
	payload := map[string]any{"service": "billing", "lines": []string{"[billing] ERROR payment failed: provider timeout"}}

	postJSONForTest(t, handler, "/api/ingest", payload, http.StatusUnauthorized)
	postJSONWithHeadersForTest(t, handler, "/api/ingest", payload, map[string]string{"Authorization": "Bearer wrong-token"}, http.StatusForbidden)
	ok := postJSONWithHeadersForTest(t, handler, "/api/ingest", payload, map[string]string{"Authorization": "Bearer stage-four-token"}, http.StatusOK)
	if ok["processed"].(float64) != 1 {
		t.Fatalf("expected authorized ingest to process one line: %+v", ok)
	}
	ok = postJSONWithHeadersForTest(t, handler, "/api/ingest", payload, map[string]string{"X-Seshat-Token": "stage-four-token"}, http.StatusOK)
	if ok["processed"].(float64) != 1 {
		t.Fatalf("expected X-Seshat-Token ingest to process one line: %+v", ok)
	}
}

func TestReadOnlyBlocksMutatingEndpoints(t *testing.T) {
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Security.UI.Mode = runtimeconfig.UIModeReadOnly
	})
	postJSONForTest(t, handler, "/api/ingest", map[string]any{"lines": []string{"hello"}}, http.StatusForbidden)
	postJSONForTest(t, handler, "/api/sources", map[string]any{
		"name": "blocked",
		"type": "file_tail",
		"config": map[string]any{
			"path":             filepath.Join(t.TempDir(), "app.log"),
			"poll_interval_ms": 250,
		},
	}, http.StatusForbidden)
	putJSONForTest(t, handler, "/api/schema", map[string]any{"yaml": "version: \"0.1.0\"\nevents: []\n"}, http.StatusForbidden)
	getJSONForTest(t, handler, "/api/stats", http.StatusOK)
}

func TestClassifyIsProtectedWhenTokenEnabled(t *testing.T) {
	t.Setenv("SESHAT_INGEST_TOKEN", "classify-token")
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Security.IngestToken.Enabled = true
	})
	payload := map[string]any{"service": "billing", "logLine": "[billing] ERROR payment failed: provider timeout"}
	postJSONForTest(t, handler, "/api/classify", payload, http.StatusUnauthorized)
	postJSONWithHeadersForTest(t, handler, "/api/classify", payload, map[string]string{"Authorization": "Bearer classify-token"}, http.StatusOK)
}

func TestCORSBehavior(t *testing.T) {
	disabled := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Server.CORS.Enabled = false
	})
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	req.Header.Set("Origin", "http://localhost:5173")
	rec := httptest.NewRecorder()
	disabled.ServeHTTP(rec, req)
	if rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatalf("CORS disabled should not emit allow origin header")
	}

	enabled := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Server.CORS.Enabled = true
		cfg.Server.CORS.AllowedOrigins = []string{"http://allowed.example"}
	})
	preflight := httptest.NewRequest(http.MethodOptions, "/api/ingest", nil)
	preflight.Header.Set("Origin", "http://allowed.example")
	preflight.Header.Set("Access-Control-Request-Method", "POST")
	preflightRecorder := httptest.NewRecorder()
	enabled.ServeHTTP(preflightRecorder, preflight)
	if preflightRecorder.Code != http.StatusNoContent || preflightRecorder.Header().Get("Access-Control-Allow-Origin") != "http://allowed.example" {
		t.Fatalf("allowed preflight failed: code=%d headers=%v", preflightRecorder.Code, preflightRecorder.Header())
	}
	disallowed := httptest.NewRequest(http.MethodGet, "/health", nil)
	disallowed.Header.Set("Origin", "http://blocked.example")
	disallowedRecorder := httptest.NewRecorder()
	enabled.ServeHTTP(disallowedRecorder, disallowed)
	if disallowedRecorder.Code != http.StatusForbidden || disallowedRecorder.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Fatalf("disallowed origin should be rejected without allow header: code=%d headers=%v", disallowedRecorder.Code, disallowedRecorder.Header())
	}
}

func TestRequestAndLineLimits(t *testing.T) {
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Limits.MaxRequestBytes = 2048
		cfg.Limits.MaxLineBytes = 64
		cfg.Limits.MaxBatchLines = 2
	})
	postJSONForTest(t, handler, "/api/ingest", map[string]any{"lines": []string{"one", "two", "three"}}, http.StatusRequestEntityTooLarge)
	postJSONForTest(t, handler, "/api/classify", map[string]any{"logLine": strings.Repeat("x", 65)}, http.StatusRequestEntityTooLarge)
	postJSONForTest(t, handler, "/api/ingest", map[string]any{"lines": []string{strings.Repeat("x", 65)}}, http.StatusRequestEntityTooLarge)
	putJSONForTest(t, handler, "/api/schema", map[string]any{"yaml": strings.Repeat("x", 3000)}, http.StatusRequestEntityTooLarge)
	postJSONForTest(t, handler, "/api/sources", map[string]any{
		"name": "oversized",
		"type": "file_tail",
		"config": map[string]any{
			"path":             strings.Repeat("x", 3000),
			"poll_interval_ms": 250,
		},
	}, http.StatusRequestEntityTooLarge)
}

func TestFileTailUsesConfiguredLineLimit(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "app.log")
	if err := os.WriteFile(logPath, []byte(""), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Security.FileRoots = []string{filepath.Dir(logPath)}
		cfg.Limits.MaxLineBytes = 32
	})
	create := postJSONForTest(t, handler, "/api/sources", map[string]any{
		"name": "limited-tail",
		"type": "file_tail",
		"config": map[string]any{
			"path":             logPath,
			"start_at":         "end",
			"poll_interval_ms": 250,
		},
		"start": true,
	}, http.StatusCreated)
	id := create["source"].(map[string]any)["id"].(string)
	waitForAPIStatus(t, handler, id, "running")
	appendTestLine(t, logPath, strings.Repeat("x", 40)+"\n")
	waitForAPICounter(t, handler, id, "lines_dropped", 1)
}

func TestSecurityStatusAndMetricsAreSafe(t *testing.T) {
	t.Setenv("SESHAT_INGEST_TOKEN", "do-not-leak")
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Security.IngestToken.Enabled = true
	})
	postJSONForTest(t, handler, "/api/ingest", map[string]any{"lines": []string{"x"}}, http.StatusUnauthorized)
	status := getJSONForTest(t, handler, "/api/security/status", http.StatusOK)
	raw, _ := json.Marshal(status)
	if bytes.Contains(raw, []byte("do-not-leak")) {
		t.Fatalf("security status leaked token: %s", raw)
	}
	request := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	text := recorder.Body.String()
	required := []string{"seshat_security_mode", "seshat_security_auth_failures_total", "seshat_security_write_rejections_total", "seshat_request_rejections_total"}
	for _, name := range required {
		if !strings.Contains(text, name) {
			t.Fatalf("expected security metric %s in:\n%s", name, text)
		}
	}
	forbidden := []string{"token=", "authorization=", "do-not-leak", "source_id=", "file_path="}
	for _, value := range forbidden {
		if strings.Contains(text, value) {
			t.Fatalf("forbidden value %q in metrics:\n%s", value, text)
		}
	}
}

func postJSONForTest(t *testing.T, handler http.Handler, path string, payload any, expectedStatus int) map[string]any {
	t.Helper()
	return postJSONWithHeadersForTest(t, handler, path, payload, nil, expectedStatus)
}

func postJSONWithHeadersForTest(t *testing.T, handler http.Handler, path string, payload any, headers map[string]string, expectedStatus int) map[string]any {
	t.Helper()
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(raw))
	request.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		request.Header.Set(key, value)
	}
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != expectedStatus {
		t.Fatalf("expected status %d, got %d body=%s", expectedStatus, recorder.Code, recorder.Body.String())
	}
	var response map[string]any
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	return response
}

func putJSONForTest(t *testing.T, handler http.Handler, path string, payload any, expectedStatus int) map[string]any {
	t.Helper()
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPut, path, bytes.NewReader(raw))
	request.Header.Set("Content-Type", "application/json")
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != expectedStatus {
		t.Fatalf("expected status %d, got %d body=%s", expectedStatus, recorder.Code, recorder.Body.String())
	}
	var response map[string]any
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	return response
}

func secureHandlerForTest(t *testing.T, mutate func(*runtimeconfig.RuntimeConfig)) http.Handler {
	t.Helper()
	resolved := runtimeconfig.Resolved{
		Config:   runtimeconfig.DefaultConfig(),
		Source:   runtimeconfig.ConfigSource{Path: "test", Loaded: true, Explicit: true},
		LoadedAt: time.Now(),
	}
	mutate(&resolved.Config)
	handler, err := NewHandlerWithConfig(resolved)
	if err != nil {
		t.Fatal(err)
	}
	return handler
}

func getJSONForTest(t *testing.T, handler http.Handler, path string, expectedStatus int) map[string]any {
	t.Helper()
	request := httptest.NewRequest(http.MethodGet, path, nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != expectedStatus {
		t.Fatalf("expected status %d, got %d body=%s", expectedStatus, recorder.Code, recorder.Body.String())
	}
	var response map[string]any
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	return response
}

func getSourceForTest(t *testing.T, handler http.Handler, id string) map[string]any {
	t.Helper()
	request := httptest.NewRequest(http.MethodGet, "/api/sources/"+id, nil)
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	if recorder.Code != http.StatusOK {
		t.Fatalf("expected source status 200, got %d body=%s", recorder.Code, recorder.Body.String())
	}
	var response map[string]any
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	return response["source"].(map[string]any)
}

func waitForAPIStatus(t *testing.T, handler http.Handler, id string, status string) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		source := getSourceForTest(t, handler, id)
		if source["status"] == status {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("source %s did not reach status %s", id, status)
}

func waitForAPICounter(t *testing.T, handler http.Handler, id string, counter string, expected float64) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		source := getSourceForTest(t, handler, id)
		counters := source["counters"].(map[string]any)
		if counters[counter] == expected {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("source %s counter %s did not reach %.0f", id, counter, expected)
}

func appendTestLine(t *testing.T, path string, line string) {
	t.Helper()
	file, err := os.OpenFile(path, os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	if _, err := file.WriteString(line); err != nil {
		t.Fatal(err)
	}
}

func TestPilotPolicies(t *testing.T) {
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Security.DisableDemo = true })
	for _, action := range []string{"load", "reset"} {
		postJSONForTest(t, handler, "/api/demo/"+action, map[string]any{}, 403)
	}
	lines := []string{"{\"outer\":{\"secret\":[\"sensitive\", \"sensitive\"]}}", "password=\"first\nsensitive\"", "ip=2001:db8::1", "{\"outer\":{\"token\":\"sensitive\"}}"}
	for _, line := range lines {
		for _, path := range []string{"/api/evaluate", "/api/classify"} {
			result := postJSONForTest(t, handler, path, map[string]any{"logLine": line, "service": "token=sensitive"}, 200)
			raw, _ := json.Marshal(result)
			if bytes.Contains(raw, []byte("sensitive")) || bytes.Contains(raw, []byte("2001:db8")) {
				t.Fatal(string(raw))
			}
		}
	}
	for _, path := range []string{"/api/events", "/metrics", "/api/stats"} {
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if strings.Contains(w.Body.String(), "sensitive") || strings.Contains(w.Body.String(), "2001:db8") {
			t.Fatal(path)
		}
	}
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("POST", "/api/classify", strings.NewReader("{\"logLine\":\"\xff\"}")))
	if w.Code != 400 {
		t.Fatal("accepted invalid encoding")
	}
	if getJSONForTest(t, handler, "/api/stats", 200)["totalProcessed"] != float64(len(lines)) {
		t.Fatal("dry run wrote events")
	}
}

func TestHTTPSeriesBudget(t *testing.T) {
	handler := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {})
	for batch := range 10 {
		lines := make([]string, 1000)
		for i := range lines {
			lines[i] = "[service" + strconv.Itoa(batch*1000+i) + "] routine note"
		}
		if postJSONForTest(t, handler, "/api/ingest", map[string]any{"lines": lines}, 200)["processed"] != float64(len(lines)) {
			t.Fatal("missing lines")
		}
	}
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest("GET", "/metrics", nil))
	for _, prefix := range []string{"seshat_log_events_total{", "seshat_processed_logs_total{", "seshat_unknown_events_total{"} {
		n, total := 0, 0
		for _, line := range strings.Split(w.Body.String(), "\n") {
			if strings.HasPrefix(line, prefix) {
				n++
				v, err := strconv.Atoi(line[strings.LastIndex(line, " ")+1:])
				if err != nil {
					t.Fatal(err)
				}
				total += v
			}
		}
		if n != 129 || total != 10000 {
			t.Fatal(prefix, n, total)
		}
	}
}

func TestWindowAfterEviction(t *testing.T) {
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Storage.Retention.SemanticEvents = 500 })
	lines := make([]string, 600)
	for i := range lines {
		lines[i] = "[api] routine note"
		if i < 100 || i == 599 {
			lines[i] = "[billing] payment failed: provider timeout"
		}
	}
	lines[0] += " qa-matching-sentinel"
	postJSONForTest(t, h, "/api/ingest", map[string]any{"lines": lines}, 200)
	recent := getJSONForTest(t, h, "/api/events?limit=500", 200)["events"].([]any)
	high := getJSONForTest(t, h, "/api/events?severity=high&limit=500", 200)["events"].([]any)
	stats := getJSONForTest(t, h, "/api/stats", 200)
	if len(recent) != 500 || len(high) != 1 || stats["totalProcessed"] != float64(600) {
		t.Fatal(len(recent), len(high), stats)
	}
	if strings.Contains(high[0].(map[string]any)["sanitizedLog"].(string), "sentinel") {
		t.Fatal("oldest event survived eviction")
	}
}

func TestReadOnlyEvaluate(t *testing.T) {
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Security.UI.Mode = runtimeconfig.UIModeReadOnly })
	body := map[string]any{"logLine": "[billing] payment failed: provider timeout"}
	postJSONForTest(t, h, "/api/evaluate", body, 200)
	for _, path := range []string{"classify", "demo/load", "demo/reset"} {
		postJSONForTest(t, h, "/api/"+path, body, 403)
	}
	if getJSONForTest(t, h, "/api/stats", 200)["totalProcessed"] != float64(0) {
		t.Fatal("read-only mutation")
	}
}

func TestPageContract(t *testing.T) {
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Storage.Retention.SemanticEvents = 3 })
	postJSONForTest(t, h, "/api/ingest", map[string]any{"lines": []string{"[api] first password=hidden", "[api] second", "[billing] other"}}, 200)
	const path = "/api/events?service=api&limit=1&order=asc"
	first := getJSONForTest(t, h, path, 200)
	if first["matching"] != float64(2) || first["retained"] != float64(3) {
		t.Fatal(first)
	}
	cursor := first["nextCursor"].(string)
	next := getJSONForTest(t, h, path+"&cursor="+cursor, 200)
	if next["events"].([]any)[0].(map[string]any)["sanitizedLog"] != "[api] second" {
		t.Fatal(next)
	}
	for _, filter := range []string{"q=hidden", "until=2000-01-01T00:00:00Z", "from=2100-01-01T00:00:00Z"} {
		if getJSONForTest(t, h, path+"&"+filter, 200)["matching"] != float64(0) {
			t.Fatal(filter)
		}
	}
	for _, filter := range []string{"cursor=bad", "from=bad", "minutes=-1"} {
		getJSONForTest(t, h, path+"&"+filter, 400)
	}
	postJSONForTest(t, h, "/api/classify", map[string]any{"logLine": "new"}, 200)
	getJSONForTest(t, h, path+"&cursor="+cursor, 409)
}

func TestTypedIngestHistogram(t *testing.T) {
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {})
	postJSONForTest(t, h, "/api/ingest", map[string]any{"lines": []string{"duration=20ms status=204 timestamp=2001-02-01T10:00:00Z", "duration=2s", "duration=invalid", "nothing"}}, 200)
	e := getJSONForTest(t, h, "/api/events?order=asc", 200)["events"].([]any)[0].(map[string]any)
	if e["httpStatus"] != float64(204) || e["durationMs"] != float64(20) || e["eventTime"] == e["timestamp"] {
		t.Fatal(e)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/metrics", nil))
	for _, line := range []string{"seshat_duration_seconds_count 2", "seshat_duration_seconds_sum 2.02", "seshat_duration_seconds_bucket{le=\"0.025\"} 1", "seshat_duration_seconds_bucket{le=\"+Inf\"} 2"} {
		if !strings.Contains(w.Body.String(), line) {
			t.Fatal(line)
		}
	}
}

func TestVersionedDraft(t *testing.T) {
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {})
	first := getJSONForTest(t, h, "/api/schema/revision", 200)
	raw := first["yaml"].(string)
	next := strings.ReplaceAll(raw, "PAYMENT_PROVIDER_TIMEOUT", "PILOT_TIMEOUT")
	payload := map[string]any{"yaml": next, "revision": first["revision"], "lines": []string{"[billing] payment failed: provider timeout token=masked-value"}}
	cmp := postJSONForTest(t, h, "/api/schema/compare", payload, 200)
	row := cmp["rows"].([]any)[0].(map[string]any)
	if row["active"] != "PAYMENT_PROVIDER_TIMEOUT" || row["draft"] != "PILOT_TIMEOUT" || strings.Contains(row["example"].(string), "masked-value") {
		t.Fatal(row)
	}
	putJSONForTest(t, h, "/api/schema", map[string]any{"yaml": next}, 428)
	applied := putJSONForTest(t, h, "/api/schema", payload, 200)
	putJSONForTest(t, h, "/api/schema", payload, 409)
	postJSONForTest(t, h, "/api/schema/rollback", payload, 409)
	reverted := postJSONForTest(t, h, "/api/schema/rollback", map[string]any{"revision": applied["revision"]}, 200)
	if reverted["yaml"] != raw || reverted["revision"] == first["revision"] {
		t.Fatal("rollback must issue a new revision")
	}
	payload["revision"] = reverted["revision"]
	after := postJSONForTest(t, h, "/api/schema/compare", payload, 200)
	if after["rows"].([]any)[0].(map[string]any)["active"] != row["active"] {
		t.Fatal("rollback changed classification")
	}
	if getJSONForTest(t, h, "/api/stats", 200)["totalProcessed"] != float64(0) {
		t.Fatal("comparison wrote data")
	}
}

func TestHTTPRevisionBudget(t *testing.T) {
	if os.Getenv("SESHAT_TEST_CHURN") != "1" {
		t.Skip("set SESHAT_TEST_CHURN=1 for 10,000 YAML replacements")
	}
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {})
	first := getJSONForTest(t, h, "/api/schema/revision", 200)
	raw := first["yaml"].(string)
	// Keep only the timeout and fallback rules.
	raw = raw[:strings.Index(raw, "  - name: PAYMENT_DECLINED")] + raw[strings.Index(raw, "  - name: UNKNOWN"):]
	revision := first["revision"]
	for i := range 10000 {
		name := "TIMEOUT_" + strconv.Itoa(i)
		yaml := strings.ReplaceAll(raw, "PAYMENT_PROVIDER_TIMEOUT", name)
		revision = putJSONForTest(t, h, "/api/schema", map[string]any{"yaml": yaml, "revision": revision}, 200)["revision"]
		postJSONForTest(t, h, "/api/classify", map[string]any{"logLine": "[billing] payment failed: provider timeout"}, 200)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, httptest.NewRequest("GET", "/metrics", nil))
	n, total := 0, 0
	for _, line := range strings.Split(w.Body.String(), "\n") {
		if strings.HasPrefix(line, "seshat_log_events_total{") {
			n++
			value, err := strconv.Atoi(line[strings.LastIndex(line, " ")+1:])
			if err != nil {
				t.Fatal(err)
			}
			total += value
		}
	}
	if n != 129 || total != 10000 {
		t.Fatal(n, total)
	}
}
