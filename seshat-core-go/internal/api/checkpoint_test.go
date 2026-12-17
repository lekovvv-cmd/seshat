package runtimeapi

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	runtimeconfig "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/config"
)

func TestCheckpointRecovery(t *testing.T) {
	root := t.TempDir()
	path := filepath.Join(root, "input.log")
	state := filepath.Join(t.TempDir(), "state.json")
	write := func(content string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(content), 0600); err != nil {
			t.Fatal(err)
		}
	}
	start := func() *runtimeHandler {
		h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
			cfg.Security.FileRoots = []string{root}
			cfg.Storage.CheckpointPath = state
			cfg.Sources = []runtimeconfig.SourceConfig{{Name: "input", Type: "file_tail", Service: "pilot", Enabled: true, Config: runtimeconfig.FileTailSourceConfig{Path: path, StartAt: "beginning", PollIntervalMS: 250}}}
		}).(*runtimeHandler)
		t.Cleanup(h.registry.Shutdown)
		return h
	}
	stop := func(h *runtimeHandler) {
		t.Helper()
		h.registry.Shutdown()
		if err := h.save(); err != nil {
			t.Fatal(err)
		}
	}
	write("first token=qa-secret\npart")
	h := start()
	waitForAPICounter(t, h, "src_000001", "lines_processed", 1)
	stop(h)
	raw, err := os.ReadFile(state)
	if err != nil || bytes.Contains(raw, []byte("qa-secret")) || bytes.Contains(raw, []byte("part")) {
		t.Fatal("unsafe checkpoint", err)
	}
	appendTestLine(t, path, "ial\n")
	h = start()
	waitForAPICounter(t, h, "src_000001", "lines_processed", 1)
	if h.events.Stats().TotalProcessed != 2 || h.events.Stats().Redactions.Token != 1 {
		t.Fatal(h.events.Stats())
	}
	if err = os.Rename(path, path+".old"); err != nil {
		t.Fatal(err)
	}
	waitForAPIStatus(t, h, "src_000001", "degraded")
	write("rotate\n")
	waitForAPICounter(t, h, "src_000001", "lines_processed", 2)
	write("change\n")
	waitForAPICounter(t, h, "src_000001", "lines_processed", 3)
	stop(h)
	if err = os.Remove(path); err != nil {
		t.Fatal(err)
	}
	h = start()
	waitForAPIStatus(t, h, "src_000001", "degraded")
	write("new\n")
	waitForAPICounter(t, h, "src_000001", "lines_processed", 1)
	stop(h)
	if h.events.Stats().TotalProcessed != 5 {
		t.Fatal(h.events.Stats())
	}
	if err = os.WriteFile(state, []byte("invalid"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err = restore(state, h.events); err == nil {
		t.Fatal("corrupt state accepted")
	}
}
