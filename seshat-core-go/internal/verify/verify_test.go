package verify

import (
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func payment(t *testing.T) schema.EventSchema {
	t.Helper()
	loaded, err := schema.LoadSchemaFromFile("examples/packs/payment/events.yaml")
	if err != nil {
		t.Fatal(err)
	}
	return loaded.Schema
}

func write(t *testing.T, dir, name, content string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.WriteFile(path, []byte(content), 0600); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestSwappedDecisionsDespiteIdenticalTotals(t *testing.T) {
	sch := payment(t)
	root := schema.ResolveInputPath("examples/release")
	before, after, incidents := filepath.Join(root, "baseline"), filepath.Join(root, "candidate"), filepath.Join(root, "incidents")
	for _, source := range []string{"", before} {
		replay, err := Replay(incidents, source, sch)
		if err != nil || !replay.Passed || replay.Scenarios != 3 {
			t.Fatalf("baseline: %v %v", replay, err)
		}
	}
	diff, err := Diff(before, after, "", sch, sch)
	if err != nil {
		t.Fatal(err)
	}
	replay, err := Replay(incidents, after, sch)
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range []Report{diff, replay} {
		if r.Passed || len(r.Changes) != 2 || !maps.Equal(r.Expected, r.Actual) || r.Scenarios != 3 {
			t.Fatal(r)
		}
		startup, timeout := r.Changes[0], r.Changes[1]
		if startup.ID != "startup" || startup.Added[0].EventType != "PAYMENT_PROVIDER_TIMEOUT" ||
			timeout.ID != "timeout" || timeout.Lost[0].EventType != "PAYMENT_PROVIDER_TIMEOUT" || timeout.Added[0].EventType != "UNKNOWN" {
			t.Fatal(r)
		}
		raw, _ := json.Marshal(r)
		if strings.Contains(string(raw)+r.String(), "synthetic-fixture") {
			t.Fatal("sensitive input in report")
		}
	}
}

func TestDiffIgnoresOrderAndVolatileData(t *testing.T) {
	sch := payment(t)
	dir := t.TempDir()
	a := write(t, dir, "before.txt", "[pay] payment succeeded duration=40ms\n[pay] payment started\n[pay] payment started\n")
	b := write(t, dir, "after.txt", "[pay] payment started\r\n[pay] payment started\r\n[pay] charge captured duration=3s\r\n")
	r, err := Diff(a, b, "", sch, sch)
	if err != nil || !r.Passed {
		t.Fatalf("%v %v", r, err)
	}
	write(t, dir, "after.txt", "[pay] payment started\n[pay] charge captured duration=bad\n")
	r, err = Diff(a, b, "", sch, sch)
	if err != nil || r.Passed || len(r.Changes[0].Lost) != 2 || r.Changes[0].Added[0].ParseErrors != "durationMs" {
		t.Fatalf("%v %v", r, err)
	}
}

func TestDetectChangedDimensions(t *testing.T) {
	sch := payment(t)
	dir := t.TempDir()
	original := "[billing] payment succeeded status=200 timestamp=2024-01-02T03:04:05Z duration=2s token=one"
	a := write(t, dir, "before", original)
	for _, tc := range [][2]string{{"billing", "other"}, {"200", "201"}, {"timestamp", "date"}, {"duration", "timeTaken"}, {"token=one", ""}} {
		b := write(t, dir, "after", strings.Replace(original, tc[0], tc[1], 1))
		r, err := Diff(a, b, "", sch, sch)
		if err != nil || r.Passed || !maps.Equal(r.Expected, r.Actual) {
			t.Fatalf("change %v: %v %v", tc, r, err)
		}
	}
	next := payment(t)
	for i, event := range next.Events {
		if event.Name == "PAYMENT_SUCCESS" {
			next.Events[i].Severity = "critical"
		}
	}
	r, err := Diff(a, a, "", sch, next)
	if err != nil || r.Passed || r.Changes[0].Added[0].Severity != "critical" {
		t.Fatalf("severity: %v %v", r, err)
	}
}

func TestSeriesCountTracksDistinctLabelsAcrossScenarios(t *testing.T) {
	sch := payment(t)
	before, after := t.TempDir(), t.TempDir()
	for _, name := range []string{"a.txt", "b.txt"} {
		write(t, before, name, "[pay] payment succeeded status=200\n[pay] payment succeeded status=201")
		write(t, after, name, "[pay] payment succeeded status=200\n[other] payment succeeded status=201")
	}
	report, err := Diff(before, after, "", sch, sch)
	if err != nil || report.ExpectedSeries != 1 || report.ActualSeries != 2 || report.Passed {
		t.Fatal(report, err)
	}
}

func TestInventoryAndInvalidInput(t *testing.T) {
	sch := payment(t)
	before, after := t.TempDir(), t.TempDir()
	write(t, before, "missing.log", "payment started")
	if _, err := Diff(before, after, "", sch, sch); err == nil {
		t.Fatal("empty candidate directory passed")
	}
	write(t, after, "new.txt", "payment started")
	r, err := Diff(before, after, "", sch, sch)
	if err != nil || len(r.Changes) != 2 || r.Changes[0].Status != "missing" || r.Changes[1].Status != "new" {
		t.Fatal(r, err)
	}
	write(t, after, "new.log", "payment succeeded")
	if _, err := Diff(before, after, "", sch, sch); err == nil {
		t.Fatal("duplicate stem accepted")
	}
	for _, bad := range []string{strings.Repeat("x", maxLine+1), "\xff", "  \n"} {
		if err := Capture("test", "", "-", filepath.Join(t.TempDir(), "out.json"), strings.NewReader(bad), sch); err == nil {
			t.Fatal("invalid capture accepted")
		}
	}
}

func TestCaptureAndIndependentExpectation(t *testing.T) {
	sch := payment(t)
	dir := t.TempDir()
	path := filepath.Join(dir, "recording.json")
	raw := "provider timeout token=abc123 user_id=471123\nprovider timeout token=def456 user_id=928371"
	if err := Capture("provider", "billing", "-", path, strings.NewReader(raw), sch); err != nil {
		t.Fatal(err)
	}
	if err := Capture("provider", "billing", "-", path, strings.NewReader("replacement"), sch); err == nil {
		t.Fatal("overwrote a recording")
	}
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	for _, v := range []string{"abc123", "471123", "def456", "928371"} {
		if strings.Contains(string(data), v) {
			t.Fatal("unmasked capture")
		}
	}
	in, err := readIncident(path)
	if err != nil || len(in.Expect) != 1 || in.Expect[0].Count != 2 || in.Expect[0].Masks != "ID=1,TOKEN=1" {
		t.Fatal(in, err)
	}
	report, err := Replay(path, "", sch)
	if err != nil || !report.Passed {
		t.Fatal(report, err)
	}
	// A reviewer can reject a classifier decision without changing the recorded lines.
	in.Expect[0].EventType = "PAYMENT_PROVIDER_ERROR"
	modified, _ := json.Marshal(in)
	write(t, dir, "reviewed.json", string(modified))
	if _, err := Replay(dir, "", sch); err == nil {
		t.Fatal("duplicate incident IDs accepted")
	}
	report, err = Replay(filepath.Join(dir, "reviewed.json"), "", sch)
	if err != nil || report.Passed || report.Changes[0].Lost[0].Count != 2 {
		t.Fatal(report, err)
	}
	for _, bad := range []string{string(data) + "{}", strings.Replace(string(data), "\"version\": 1", "\"version\": 2", 1),
		strings.Replace(string(data), "\"count\": 2", "\"count\": 0", 1), strings.Replace(string(data), "\"count\"", "\"countTypo\"", 1)} {
		write(t, dir, "bad.json", bad)
		if _, err := Replay(filepath.Join(dir, "bad.json"), "", sch); err == nil {
			t.Fatal("invalid incident accepted")
		}
	}
}

func TestRejectAmbiguousOrUnsafeIncident(t *testing.T) {
	sch := payment(t)
	dir := t.TempDir()
	data, err := os.ReadFile(schema.ResolveInputPath("examples/release/incidents/timeout.json"))
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range [][2]string{
		{`"count": 1`, `"count": 2, "count": 1`},
		{`"count": 1`, `"count": 2, "Count": 1`},
		{`"count": 1`, `"count": 1, "hasDuration": null`},
		{`"version": 1`, `"version": 2, "version": 1`},
		{`"TOKEN=1"`, `"TOKEN=1,TOKEN=2"`},
		{`"TOKEN=1"`, `"token=private-value"`},
		{`"component": "payment"`, `"component": "password=private-value"`},
		{`"count": 1`, `"count": 1, "parseErrors": "private-value"`},
	} {
		path := write(t, dir, "incident.json", strings.Replace(string(data), tc[0], tc[1], 1))
		if _, err := Replay(path, "", sch); err == nil || strings.Contains(err.Error(), "private-value") {
			t.Errorf("expected safe input error for %s, got %v", tc[1], err)
		}
	}
}

func TestReplayCandidateInventory(t *testing.T) {
	sch := payment(t)
	incidents := schema.ResolveInputPath("examples/release/incidents")
	dir := t.TempDir()
	write(t, dir, "startup.txt", "[billing] routine note")
	write(t, dir, "success.txt", "")
	write(t, dir, "extra.txt", "payment succeeded")
	report, err := Replay(incidents, dir, sch)
	if err != nil || report.Passed || len(report.Changes) != 3 {
		t.Fatal(report, err)
	}
	got := map[string]string{}
	for _, change := range report.Changes {
		got[change.ID] = change.Status
	}
	if !maps.Equal(got, map[string]string{"success": "changed", "timeout": "missing", "extra": "new"}) {
		t.Fatal(got)
	}
}
