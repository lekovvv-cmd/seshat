package verify

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMonitoringScore(t *testing.T) {
	lib, err := LoadLibrary("", "")
	if err != nil {
		t.Fatal(err)
	}
	full, err := lib.Score(ScoreOptions{})
	if err != nil || !full.Passed || full.Library != "embedded" || full.Schema != "library" || full.Inputs != "reviewed" || full.Tested != 18 || full.Detected != 12 || full.TestedControls != 6 || full.DetectionRate == nil || *full.DetectionRate != 1 {
		t.Fatalf("%v %+v", err, full)
	}
	dir := t.TempDir()
	opts := ScoreOptions{Stack: "go", Candidate: dir}
	empty, err := lib.Score(opts)
	if err != nil || empty.Passed || empty.Untested != 3 || empty.Tested != 0 || empty.Missed != 0 || empty.DetectionRate != nil {
		t.Fatalf("%v %+v", err, empty)
	}
	put := func(name, line string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, name), []byte(line), 0600); err != nil {
			t.Fatal(err)
		}
	}
	put("go-panic.txt", "")
	put("go-healthy.log", "context deadline exceeded token=not-for-reports\ncontext deadline exceeded")
	partial, err := lib.Score(opts)
	if err != nil || partial.Passed || partial.Inputs != "candidate" || partial.Tested != 2 || partial.Missed != 1 || partial.Untested != 1 || partial.FalseAlarms != 1 || partial.DetectionRate == nil || *partial.DetectionRate != 0 {
		t.Fatalf("%v %+v", err, partial)
	}
	for _, row := range partial.Results {
		want := map[string]string{"go-panic": "missed", "go-healthy": "false_alarm", "go-deadline": "untested"}[row.ID]
		if row.Status != want || row.Input != "incidents/"+row.ID+".json" {
			t.Errorf("%+v", row)
		}
	}
	data, err := json.Marshal(partial)
	if err != nil || strings.Contains(string(data)+partial.String(), "not-for-reports") {
		t.Fatal("unsafe report")
	}
	put("go-deadline.txt", "context deadline exceeded duration=1s")
	scored, err := lib.Score(opts)
	if err != nil || scored.DetectionRate == nil || *scored.DetectionRate != 0.5 || scored.Detected != 1 || scored.Untested != 0 {
		t.Fatalf("%v %+v", err, scored)
	}
	put("go-panic.log", "duplicate")
	if _, err = lib.Score(opts); err == nil {
		t.Fatal("duplicate scenario accepted")
	}
}

func TestScorePreservesOtherSignalChanges(t *testing.T) {
	lib, err := LoadLibrary("", "")
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	for _, tc := range []struct {
		id, line, status string
		alarms           int
	}{
		{"go-healthy", "something else", "changed", 0},
		{"go-deadline", "context deadline exceeded", "missed", 0},
		{"go-deadline", "context deadline exceeded duration=1s\ncontext deadline exceeded duration=1s", "detected", 0},
		{"go-healthy", "context deadline exceeded", "false_alarm", 1},
	} {
		if err := os.WriteFile(filepath.Join(dir, tc.id+".txt"), []byte(tc.line), 0600); err != nil {
			t.Fatal(err)
		}
		r, err := lib.Score(ScoreOptions{Candidate: dir, ID: tc.id})
		if err != nil || r.Passed || len(r.Results) != 1 || r.Results[0].Status != tc.status || r.FalseAlarms != tc.alarms {
			t.Fatalf("%v %+v", err, r)
		}
	}
}
