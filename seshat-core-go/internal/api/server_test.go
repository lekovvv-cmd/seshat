package runtimeapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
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
	handler, err := NewHandler("")
	if err != nil {
		t.Fatal(err)
	}
	logPath := filepath.Join(t.TempDir(), "app.log")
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
	handler, err := NewHandler("")
	if err != nil {
		t.Fatal(err)
	}
	createPayload := map[string]any{
		"name": "missing",
		"type": "file_tail",
		"config": map[string]any{
			"path":             filepath.Join(t.TempDir(), "missing.log"),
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
	handler, err := NewHandler("")
	if err != nil {
		t.Fatal(err)
	}
	logPath := filepath.Join(t.TempDir(), "app.log")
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
