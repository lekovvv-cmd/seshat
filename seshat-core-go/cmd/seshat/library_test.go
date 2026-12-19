package main

import (
	"bytes"
	"encoding/json"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/verify"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestLibraryCLI(t *testing.T) {
	run := func(code int, args ...string) string {
		t.Helper()
		var stdout, stderr bytes.Buffer
		rc := libraryCommand(args[0], args[1:], &stdout, &stderr)
		if rc != code || (rc == 2 && (stdout.Len() != 0 || stderr.Len() == 0)) || (rc != 2 && stderr.Len() != 0) {
			t.Fatalf("%v: %d %s %s", args, rc, stdout.String(), stderr.String())
		}
		return stdout.String()
	}
	dir := filepath.Join(t.TempDir(), "copy")
	run(0, "quickstart", "--help")
	run(2, "quickstart", "--candidate", dir)
	run(2, "quickstart", "extra")
	if out := run(0, "quickstart"); !strings.Contains(out, "BLOCK") || !strings.Contains(out, "ALLOW") {
		t.Fatal(out)
	}
	var pair struct{ Broken, Restored verify.GateReport }
	if err := json.Unmarshal([]byte(run(0, "quickstart", "--json")), &pair); err != nil ||
		pair.Broken.Passed || pair.Broken.Missed != 1 || pair.Broken.FalseAlarms != 1 ||
		!pair.Restored.Passed || pair.Restored.Detected != 12 || pair.Restored.TestedControls != 6 {
		t.Fatal("incorrect quickstart", err)
	}
	run(0, "library", "--help")
	run(0, "score", "--help")
	run(0, "gate", "--help")
	run(2, "gate")
	run(2, "gate", "--candidate=")
	run(2, "gate", "--stack", "go", "--candidate", dir)
	run(2, "gate", "--id", "go-panic", "--candidate", dir)
	run(2, "gate", "--candidate", t.TempDir(), "--review=")
	list := run(0, "library", "--out", dir, "--json")
	var catalog []verify.Scenario
	if err := json.Unmarshal([]byte(list), &catalog); err != nil || len(catalog) != 18 {
		t.Fatal(list)
	}
	run(2, "library", "--out", dir)
	if got := run(0, "gate", "--candidate", filepath.Join(dir, "candidate"), "--library", dir); !strings.Contains(got, "ALLOW release") {
		t.Fatal(got)
	}
	if got := run(1, "gate", "--candidate", t.TempDir()); !strings.Contains(got, "BLOCK release") {
		t.Fatal(got)
	}
	run(2, "score", "--schema=")
	run(2, "score", "--stack", "typo")
	run(2, "score", "--id", "absent")
	run(2, "score", "--library", t.TempDir())
	run(2, "score", "--candidate", filepath.Join(dir, "events.yaml"))
	run(2, "score", "--candidate", filepath.Join(dir, "missing"))
	run(2, "score", "extra")
	run(0, "score", "--library", dir, "--candidate", filepath.Join(dir, "candidate"))
	if got := run(0, "score", "--id", "java-healthy"); !strings.Contains(got, "n/a") {
		t.Fatal(got)
	}
	schema := filepath.Join(dir, "other.yaml")
	if err := os.WriteFile(schema, []byte("version: 1\nevents:\n  - name: UNKNOWN\n    severity: unknown\n    component: unknown\n"), 0600); err != nil {
		t.Fatal(err)
	}
	report := run(1, "score", "--schema", schema, "--stack", "python", "--json")
	var r verify.ScoreReport
	if err := json.Unmarshal([]byte(report), &r); err != nil || r.Missed != 2 || r.FalseAlarms != 0 || r.Passed || r.Detected != 0 {
		t.Fatal(report)
	}
	candidate := t.TempDir()
	if err := os.WriteFile(filepath.Join(candidate, "typo.txt"), []byte("discarded"), 0600); err != nil {
		t.Fatal(err)
	}
	run(2, "score", "--candidate", candidate)
}
