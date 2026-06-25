package sources

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestRegistryCreateListReadStartStop(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "app.log")
	if err := os.WriteFile(logPath, []byte(""), 0o600); err != nil {
		t.Fatal(err)
	}
	registry := NewRegistry(testProcessor("PAYMENT_PROVIDER_TIMEOUT"))
	source, err := registry.Create(CreateRequest{
		Name:    "local-app",
		Type:    SourceTypeFileTail,
		Service: "billing",
		Config: map[string]any{
			"path":             logPath,
			"start_at":         "end",
			"poll_interval_ms": float64(20),
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if source.Status != StatusConfigured {
		t.Fatalf("expected configured, got %s", source.Status)
	}
	if len(registry.List()) != 1 {
		t.Fatal("expected one source")
	}
	if _, ok := registry.Get(source.ID); !ok {
		t.Fatal("expected source by id")
	}
	started, err := registry.Start(source.ID)
	if err != nil {
		t.Fatal(err)
	}
	if started.Status != StatusStarting {
		t.Fatalf("expected starting, got %s", started.Status)
	}
	waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Status == StatusRunning
	})
	stopped, err := registry.Stop(source.ID)
	if err != nil {
		t.Fatal(err)
	}
	if stopped.Status != StatusStopped {
		t.Fatalf("expected stopped, got %s", stopped.Status)
	}
	if err := registry.Delete(source.ID); err != nil {
		t.Fatal(err)
	}
}

func TestFileTailReadsAppendedLines(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "app.log")
	if err := os.WriteFile(logPath, []byte(""), 0o600); err != nil {
		t.Fatal(err)
	}
	registry := NewRegistry(testProcessor("AUTH_FAILED"))
	source, err := registry.Create(CreateRequest{
		Name: "tail",
		Type: SourceTypeFileTail,
		Config: map[string]any{
			"path":             logPath,
			"start_at":         "end",
			"poll_interval_ms": float64(10),
		},
		Start: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Status == StatusRunning
	})
	appendLine(t, logPath, "[auth] WARN login failed for user_id=123456: invalid credentials\n")
	updated := waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Counters.LinesRead == 1 && source.Counters.LinesProcessed == 1 && source.Counters.EventsEmitted == 1
	})
	if updated.Counters.UnknownEvents != 0 {
		t.Fatalf("did not expect unknown events: %+v", updated.Counters)
	}
}

func TestFileTailMissingFileBecomesDegraded(t *testing.T) {
	registry := NewRegistry(testProcessor("UNKNOWN"))
	source, err := registry.Create(CreateRequest{
		Name: "missing",
		Type: SourceTypeFileTail,
		Config: map[string]any{
			"path":             filepath.Join(t.TempDir(), "missing.log"),
			"start_at":         "end",
			"poll_interval_ms": float64(10),
		},
		Start: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	updated := waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Status == StatusDegraded && source.LastError != nil
	})
	if updated.LastError == nil || *updated.LastError == "" {
		t.Fatalf("expected last_error, got %+v", updated)
	}
}

func TestFileTailHandlesTruncate(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "app.log")
	if err := os.WriteFile(logPath, []byte("[billing] ERROR payment failed: provider timeout\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	registry := NewRegistry(testProcessor("PAYMENT_PROVIDER_TIMEOUT"))
	source, err := registry.Create(CreateRequest{
		Name:    "tail",
		Type:    SourceTypeFileTail,
		Service: "billing",
		Config: map[string]any{
			"path":             logPath,
			"start_at":         "beginning",
			"poll_interval_ms": float64(10),
		},
		Start: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Counters.LinesProcessed == 1
	})
	if err := os.WriteFile(logPath, []byte("[billing] ERROR payment failed: provider timeout again\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Counters.LinesProcessed == 2
	})
}

func TestFileTailDropsTooLongLine(t *testing.T) {
	logPath := filepath.Join(t.TempDir(), "app.log")
	if err := os.WriteFile(logPath, []byte(""), 0o600); err != nil {
		t.Fatal(err)
	}
	registry := NewRegistry(testProcessor("UNKNOWN"))
	source, err := registry.Create(CreateRequest{
		Name: "tail",
		Type: SourceTypeFileTail,
		Config: map[string]any{
			"path":             logPath,
			"start_at":         "end",
			"poll_interval_ms": float64(10),
		},
		Start: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Status == StatusRunning
	})
	appendLine(t, logPath, string(make([]byte, defaultMaxLineBytes+1))+"\n")
	waitForSource(t, registry, source.ID, func(source Source) bool {
		return source.Counters.LinesDropped == 1 && source.Counters.LinesProcessed == 0
	})
	snapshot := registry.MetricsSnapshot()
	if len(snapshot.LinesDropped) == 0 || snapshot.LinesDropped[0].Reason != "line_too_long" {
		t.Fatalf("expected line_too_long metric, got %+v", snapshot.LinesDropped)
	}
}

func testProcessor(eventType string) Processor {
	return func(line string, service string) (ProcessResult, error) {
		return ProcessResult{EventType: eventType, Redactions: 1}, nil
	}
}

func appendLine(t *testing.T, path string, line string) {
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

func waitForSource(t *testing.T, registry *Registry, id string, predicate func(Source) bool) Source {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	var latest Source
	for time.Now().Before(deadline) {
		source, ok := registry.Get(id)
		if !ok {
			t.Fatalf("source %s not found", id)
		}
		latest = source
		if predicate(source) {
			return source
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("source did not reach expected state: %+v", latest)
	return latest
}
