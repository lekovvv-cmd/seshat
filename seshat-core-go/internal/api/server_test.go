package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	runtimeconfig "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/config"
)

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

func postJSONForTest(t *testing.T, handler http.Handler, path string, payload any, expectedStatus int) map[string]any {
	t.Helper()
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(raw))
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
