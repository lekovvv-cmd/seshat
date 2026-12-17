package main

import (
	"bytes"
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/verify"
)

func checkCommand(t *testing.T, code int, args ...string) string {
	t.Helper()
	var output, diag bytes.Buffer
	rc := verifyCommand(args[0], args[1:], strings.NewReader("payment succeeded token=test-secret\n"), &output, &diag)
	if code != rc || (code == 2 && (diag.Len() == 0 || output.Len() != 0)) || (code != 2 && diag.Len() != 0) {
		t.Fatalf("args %v: code %d, stdout %q stderr %q", args, rc, output.String(), diag.String())
	}
	return output.String()
}

func TestMonitoringRegressionCI(t *testing.T) {
	sch := "examples/packs/payment/events.yaml"
	root := schema.ResolveInputPath("examples/release")
	before, after, contracts := t.TempDir(), t.TempDir(), t.TempDir()
	for _, id := range []string{"startup", "success", "timeout"} {
		name := id + ".txt"
		for side, dir := range map[string]string{"baseline": before, "candidate": after} {
			line, err := os.ReadFile(filepath.Join(root, side, name))
			if err != nil {
				t.Fatal(err)
			}
			if id == "success" {
				line = bytes.Repeat(append(bytes.TrimSpace(line), '\n'), 98)
			}
			if err := os.WriteFile(filepath.Join(dir, name), line, 0600); err != nil {
				t.Fatal(err)
			}
		}
		checkCommand(t, 0, "capture", "--schema", sch, "--id", id, "--input", filepath.Join(before, name), "--out", filepath.Join(contracts, id+".json"))
	}
	checkCommand(t, 0, "replay", contracts, "--schema", sch)
	checkCommand(t, 0, "diff", "--baseline", before, "--candidate", before, "--schema", sch)
	for _, cmd := range [][]string{{"diff", "--baseline", before}, {"replay", contracts}} {
		args := append(cmd, "--candidate", after, "--schema", sch, "--json")
		out := checkCommand(t, 1, args...)
		if out != checkCommand(t, 1, args...) {
			t.Fatal("unstable report")
		}
		var r verify.Report
		if err := json.Unmarshal([]byte(out), &r); err != nil {
			t.Fatal(err)
		}
		want := map[string]int{"PAYMENT_SUCCESS": 98, "PAYMENT_PROVIDER_TIMEOUT": 1, "UNKNOWN": 1}
		if r.Passed || !maps.Equal(r.Expected, want) || !maps.Equal(r.Actual, want) || len(r.Changes) != 2 ||
			r.Changes[0].ID != "startup" || r.Changes[1].ID != "timeout" {
			t.Fatal(out)
		}
	}
}

func TestInvalidCommandCannotPassCI(t *testing.T) {
	for _, args := range [][]string{{"diff"}, {"replay"}, {"capture"}, {"diff", "--baseline", "a", "--candidate", "b", "--unknown"},
		{"replay", "x", "--candidate="}, {"capture", "--id", "x", "--input", "-"}, {"replay", "missing.json", "--json"}} {
		checkCommand(t, 2, args...)
	}
	path := filepath.Join(t.TempDir(), "from-stdin.json")
	checkCommand(t, 0, "capture", "--id", "from-stdin", "--input", "-", "--out", path)
	checkCommand(t, 0, "replay", path)
	checkCommand(t, 2, "capture", "--id", "from-stdin", "--input", "-", "--out", path)
}
