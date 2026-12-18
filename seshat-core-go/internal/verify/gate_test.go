package verify

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func exportSuite(t *testing.T) (Library, string) {
	t.Helper()
	lib, err := LoadLibrary("", "")
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(t.TempDir(), "suite")
	if err := ExportLibrary(dir); err != nil {
		t.Fatal(err)
	}
	return lib, dir
}

func TestReleaseGateRequiresExactReviewAndRollback(t *testing.T) {
	lib, dir := exportSuite(t)
	candidate := filepath.Join(dir, "candidate")
	path := filepath.Join(candidate, "nginx-gateway.txt")
	original, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	write := func(s string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(s), 0600); err != nil {
			t.Fatal(err)
		}
	}
	review := filepath.Join(dir, "review.json")
	var from Count
	for _, c := range lib.Cases {
		if c.ID == "nginx-gateway" {
			from = c.incident.Expect[0]
		}
	}
	to := from
	to.HTTPStatus = 503
	doc := releaseReview{Version: 1, ReviewedBy: "maintainer", Reason: "Private context stays in the review", Transitions: []transition{
		{ID: "nginx-gateway", From: []Count{from}, To: []Count{to}},
	}}
	body, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(review, body, 0600); err != nil {
		t.Fatal(err)
	}
	check := func(file string, pass bool, approved int) GateReport {
		t.Helper()
		got, err := lib.Gate(candidate, file)
		if err != nil || got.Passed != pass || len(got.Approved) != approved {
			t.Fatalf("%v %+v", err, got)
		}
		data, err := json.Marshal(got)
		if err != nil || strings.Contains(string(data)+got.String(), doc.Reason) {
			t.Fatal("unexpected review disclosure")
		}
		return got
	}
	before := check("", true, 0)
	changed := strings.Replace(string(original), " 502 ", " 503 ", 1)
	write(changed)
	check("", false, 0)
	accepted := check(review, true, 1)
	if accepted.ReviewedBy != "maintainer" || accepted.Approved[0].Lost[0] != from || accepted.Approved[0].Added[0] != to {
		t.Fatal(accepted)
	}
	for _, unexpected := range []string{"", changed + changed, strings.Replace(changed, " 503 ", " 504 ", 1), strings.Replace(changed, "[REDACTED_IP]", "-", 1)} {
		write(unexpected)
		check(review, false, 0)
	}
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if got := check(review, false, 0); got.Untested != 1 {
		t.Fatal(got)
	}
	write(string(original))
	check(review, false, 0)
	restored := check("", true, 0)
	if before.String() != restored.String() {
		t.Fatal("rollback drift")
	}
}

func TestReleaseReviewCannotWaiveFailures(t *testing.T) {
	lib, dir := exportSuite(t)
	candidate := filepath.Join(dir, "candidate")
	review := filepath.Join(dir, "review.json")
	byID := map[string]Count{}
	for _, c := range lib.Cases {
		byID[c.ID] = c.incident.Expect[0]
	}
	fault, control := byID["go-panic"], byID["go-healthy"]
	moved := fault
	moved.Component = "worker"
	valid := transition{"go-panic", []Count{fault}, []Count{moved}}
	for _, tc := range []releaseReview{
		{1, "", "reason", []transition{valid}},
		{1, "maintainer", "   ", []transition{valid}},
		{2, "maintainer", "reason", []transition{valid}},
		{1, "maintainer", "reason", nil},
		{1, "maintainer", "reason", []transition{valid, valid}},
		{1, "maintainer", "reason", []transition{{"go-healthy", []Count{control}, []Count{fault}}}},
		{1, "maintainer", "reason", []transition{{"go-panic", []Count{fault}, []Count{control}}}},
		{1, "maintainer", "reason", []transition{{"go-panic", []Count{fault}, []Count{fault}}}},
		{1, "maintainer", "reason", []transition{{"go-panic", []Count{moved}, []Count{fault}}}},
		{1, "maintainer", "reason", []transition{{"typo", []Count{fault}, []Count{moved}}}},
	} {
		body, err := json.Marshal(tc)
		if err != nil {
			t.Fatal(err)
		}
		if err = os.WriteFile(review, body, 0600); err != nil {
			t.Fatal(err)
		}
		if _, err = lib.Gate(candidate, review); err == nil {
			t.Fatalf("accepted %s", body)
		}
	}
	if _, err := lib.Gate("", ""); err == nil {
		t.Fatal("gate used reviewed inputs as candidate")
	}
	if broken, err := lib.Gate(filepath.Join(dir, "does-not-exist"), ""); err == nil || broken.Passed {
		t.Fatal("unreadable candidate did not fail closed")
	}
	lib.Cases = lib.Cases[:1]
	if _, err := lib.Gate(t.TempDir(), ""); err == nil {
		t.Fatal("accepted library without a control")
	}
}
