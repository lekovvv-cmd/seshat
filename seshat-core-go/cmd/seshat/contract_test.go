package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/verify"
)

func TestRequiredTransition(t *testing.T) {
	root := schema.ResolveInputPath("examples/taski")
	const id = "token-lookup-error"
	contract := filepath.Join(root, "token-fix.json")
	incident := filepath.Join(root, "incidents", id+".json")
	before, after := t.TempDir(), t.TempDir()
	write := func(dir, name, value string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, name), []byte(value), 0600); err != nil {
			t.Fatal(err)
		}
	}
	old := "192.0.2.1 \"GET /api/tasks/ HTTP/1.1\" 500 145\n"
	fixed := strings.Replace(old, "500", "401", 1)
	write(before, id+".txt", old)
	for _, cmd := range [][]string{{"replay", incident}, {"diff", "--service", "taski", "--baseline", before}} {
		base := append(cmd, "--schema", filepath.Join(root, "events.yaml"), "--candidate", after, "--json")
		args := append(base, "--contract", contract)
		write(after, id+".txt", fixed)
		checkCommand(t, 1, base...)
		got := checkCommand(t, 0, args...)
		var r verify.Report
		if err := json.Unmarshal([]byte(got), &r); err != nil || !r.Passed || len(r.Approved) != 1 || r.Approved[0].ID != id || len(r.Changes) != 0 {
			t.Fatal(got)
		}
		for _, bad := range []string{"", old, fixed + fixed, strings.Replace(fixed, "192.0.2.1", "-", 1), strings.Replace(fixed, "401", "404", 1)} {
			write(after, id+".txt", bad)
			if got := checkCommand(t, 1, args...); !strings.Contains(got, "candidate_mismatch") {
				t.Fatal(got)
			}
		}
		write(after, id+".txt", fixed)
		write(after, "extra.txt", old)
		if got := checkCommand(t, 1, args...); !strings.Contains(got, "approved") || !strings.Contains(got, "extra") {
			t.Fatal(got)
		}
		if err := os.Remove(filepath.Join(after, "extra.txt")); err != nil {
			t.Fatal(err)
		}
	}
	args := []string{"diff", "--service", "taski", "--schema", filepath.Join(root, "events.yaml"), "--baseline", before, "--candidate", after, "--contract", contract}
	write(before, id+".txt", fixed)
	if got := checkCommand(t, 1, args...); !strings.Contains(got, "baseline_mismatch") {
		t.Fatal(got)
	}
	data, err := os.ReadFile(contract)
	if err != nil {
		t.Fatal(err)
	}
	custom := filepath.Join(before, "rule.json")
	args[len(args)-1] = custom
	write(before, "rule.json", strings.Replace(string(data), id, "absent", 1))
	if got := checkCommand(t, 1, args...); !strings.Contains(got, "unobserved") {
		t.Fatal(got)
	}
	for _, invalid := range []string{
		"{}", "null", string(data) + "{}",
		strings.Replace(string(data), "\"version\": 1", "\"version\": 1,\"Version\": 1", 1),
		strings.Replace(string(data), "\"version\": 1", "\"version\": 2", 1),
		strings.Replace(string(data), "\"count\": 1", "\"count\": 0", 1),
		strings.Replace(string(data), "\"count\": 1", "\"count\": null", 1),
		strings.Replace(string(data), "\"count\": 1", "\"counts\": 1", 1),
		strings.Replace(string(data), "\"to\":", "\"from\":", 1),
	} {
		write(before, "rule.json", invalid)
		checkCommand(t, 2, args...)
	}
	var doc struct {
		Version     int              `json:"version"`
		Transitions []map[string]any `json:"transitions"`
	}
	for _, invalid := range []string{"empty", "no-op", "duplicate"} {
		if err := json.Unmarshal(data, &doc); err != nil {
			t.Fatal(err)
		}
		rule := doc.Transitions[0]
		switch invalid {
		case "empty":
			rule["to"] = []any{}
		case "no-op":
			rule["to"] = rule["from"]
		case "duplicate":
			doc.Transitions = append(doc.Transitions, rule)
		}
		b, err := json.Marshal(doc)
		if err != nil {
			t.Fatal(err)
		}
		write(before, "rule.json", string(b))
		checkCommand(t, 2, args...)
	}
	checkCommand(t, 2, "replay", incident, "--contract", contract)
}
