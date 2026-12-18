package verify

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func TestChecks(t *testing.T) {
	root := schema.ResolveInputPath("examples/release")
	path := filepath.Join(root, "checks.json")
	contract, err := LoadContract(path)
	if err != nil {
		t.Fatal(err)
	}
	loaded, err := schema.LoadSchemaFromFile("examples/packs/payment/events.yaml")
	if err != nil {
		t.Fatal(err)
	}
	before := filepath.Join(root, "baseline")
	dir := t.TempDir()
	write := func(id, line string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, id+".txt"), []byte(line), 0600); err != nil {
			t.Fatal(err)
		}
	}
	for _, id := range []string{"startup", "timeout", "success"} {
		data, err := os.ReadFile(filepath.Join(before, id+".txt"))
		if err != nil {
			t.Fatal(err)
		}
		write(id, string(data))
	}
	line := "[billing] INFO payment succeeded duration=40ms\n"
	for _, tc := range []struct{ input, status string }{
		{line, ""}, {line + line, "approved"}, {"", "out_of_range"}, {strings.Repeat(line, 3), "out_of_range"},
		{line + "[billing] payment succeeded\n", "changed"},
		{line + "[billing] INFO unclassified\n", "forbidden"},
	} {
		write("success", tc.input)
		r, err := contract.Diff(before, dir, "", loaded.Schema, loaded.Schema)
		if err != nil {
			t.Fatal(err)
		}
		replay, err := contract.Replay(filepath.Join(root, "incidents"), dir, loaded.Schema)
		if err != nil {
			t.Fatal(err)
		}
		for _, got := range []Report{r, replay} {
			switch tc.status {
			case "":
				if !got.Passed || len(got.Approved) != 0 {
					t.Fatal(got)
				}
			case "approved":
				if !got.Passed || len(got.Approved) != 1 {
					t.Fatal(got)
				}
			default:
				if got.Passed || len(got.Changes) != 1 || got.Changes[0].Status != tc.status {
					t.Fatalf("%s: %s", tc.status, got.String())
				}
			}
		}
	}
	write("success", strings.Repeat(line, 3))
	r, err := contract.Diff(dir, dir, "", loaded.Schema, loaded.Schema)
	if err != nil || r.Passed || !strings.Contains(r.String(), "range_baseline_mismatch") {
		t.Fatal(r, err)
	}
	write("success", line+"[billing] INFO unclassified\n")
	r, err = contract.Diff(dir, dir, "", loaded.Schema, loaded.Schema)
	if err != nil || r.Passed || !strings.Contains(r.String(), "forbidden 1 x UNKNOWN") {
		t.Fatal(r, err)
	}
}

func TestRejectInvalidChecks(t *testing.T) {
	path := filepath.Join(t.TempDir(), "check.json")
	for _, body := range []string{
		`{"id":"a"}`, `{"id":"a","forbid":["X","X"]}`, `{"id":"a","forbid":["x"]}`,
		`{"id":"a","forbid":["X"]},{"id":"a","forbid":["Y"]}`,
		`{"id":"a","ranges":[{"signal":{},"min":1,"max":2}]}`,
		`{"id":"a","ranges":[{"signal":{"eventType":"X","component":"http","service":"api","severity":"low"},"min":0,"max":2}]}`,
		`{"id":"a","ranges":[{"signal":{"eventType":"X","component":"http","service":"api","severity":"low"},"min":3,"max":2}]}`,
		`{"id":"a","forbid":["X"],"ranges":[{"signal":{"eventType":"X","component":"http","service":"api","severity":"low"},"min":1,"max":2}]}`,
	} {
		if err := os.WriteFile(path, []byte(`{"version":1,"checks":[`+body+`]}`), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := LoadContract(path); err == nil {
			t.Fatal(body)
		}
	}
}
