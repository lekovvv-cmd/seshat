package runtimeapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	runtimeconfig "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/config"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/verify"
)

func TestVerificationReadOnly(t *testing.T) {
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) { cfg.Security.UI.Mode = runtimeconfig.UIModeReadOnly })
	const base = "/api/verification/"
	getJSONForTest(t, h, base+"quickstart", 400)
	getJSONForTest(t, h, base+"quickstart?step=typo", 400)
	for _, step := range []string{"broken", "restored", "broken"} {
		report := getJSONForTest(t, h, base+"quickstart?step="+step, 200)
		if report["inputs"] != "quickstart-"+step || report["passed"] != (step == "restored") || report["tested"] != float64(18) {
			t.Fatal(report)
		}
	}
	res := httptest.NewRecorder()
	h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, base+"library", nil))
	var cases []verify.ConsoleCase
	if res.Code != 200 || res.Header().Get("Cache-Control") != "no-store" || json.Unmarshal(res.Body.Bytes(), &cases) != nil || len(cases) != 18 {
		t.Fatal("missing embedded catalog", res.Code)
	}
	input := map[string]any{"schema": "library", "stack": "go"}
	score := postJSONForTest(t, h, base+"score", input, 200)
	if score["tested"] != float64(3) || score["passed"] != true || score["inputs"] != "reviewed" {
		t.Fatal(score)
	}
	input["files"] = []any{}
	score = postJSONForTest(t, h, base+"score", input, 200)
	if score["tested"] != float64(0) || score["passed"] != false || score["detectionRate"] != nil {
		t.Fatal(score)
	}
	postJSONForTest(t, h, base+"gate", input, 400)
	delete(input, "stack")
	files := []map[string]string{}
	for _, c := range cases {
		files = append(files, map[string]string{"name": c.Incident.ID + ".log", "text": strings.Join(c.Incident.Lines, "\n")})
	}
	input["files"] = files
	if gate := postJSONForTest(t, h, base+"gate", input, 200); gate["passed"] != true {
		t.Fatal(gate)
	}
	input["files"] = files[:len(files)-1]
	if gate := postJSONForTest(t, h, base+"gate", input, 200); gate["passed"] != false || gate["untested"] != float64(1) {
		t.Fatal(gate)
	}
	input["review"] = `{"version":1,"version":1}`
	postJSONForTest(t, h, base+"gate", input, 400)
	draft := map[string]any{"schema": "library", "id": "my-fault", "service": "go", "text": "context deadline exceeded duration=250ms token=synthetic-secret"}
	preview := postJSONForTest(t, h, base+"draft", draft, 200)
	encoded, _ := json.Marshal(preview)
	if preview["passed"] != true || strings.Contains(string(encoded), "synthetic-secret") || !strings.Contains(string(encoded), "REDACTED_TOKEN") {
		t.Fatal(preview)
	}
	c := map[string]any{"kind": "fault", "stack": "go", "incident": preview["incident"]}
	workspace := map[string]any{"schema": "library", "extra": []any{c}}
	if score := postJSONForTest(t, h, base+"score", workspace, 200); score["tested"] != float64(19) || score["passed"] != true {
		t.Fatal(score)
	}
	workspace["extra"] = []any{c, c}
	postJSONForTest(t, h, base+"score", workspace, 400)
	workspace["extra"] = []any{c}
	c["kind"] = "control"
	postJSONForTest(t, h, base+"score", workspace, 400)
	if getJSONForTest(t, h, "/api/stats", 200)["totalProcessed"] != float64(0) {
		t.Fatal("verification ingested events")
	}
}

func TestVerificationLimits(t *testing.T) {
	h := secureHandlerForTest(t, func(cfg *runtimeconfig.RuntimeConfig) {
		cfg.Limits.MaxBatchLines = 2
	})
	const base = "/api/verification/"
	for _, tc := range []struct{ path, body string }{
		{"score", `{"schema":"library","files":[{"name":"../go-panic.txt","text":"x"}]}`},
		{"score", `{"schema":"library","files":[{"name":"go-panic.log"},{"name":"go-panic.txt"}]}`},
		{"score", `{"schema":"library","files":[{"name":"go-panic.txt","text":"a\nb\nc"}]}`},
		{"score", `{"schema":"library","files":[{"name":"typo.txt"}]}`},
		{"score", `{"schema":"library","files":null}`},
		{"score", `{"schema":"library","SCHEMA":"runtime"}`},
		{"score", `{"schema":"library","path":"example"}`},
		{"score", `{"schema":"library","review":"{}"}`},
		{"gate", `{"schema":"library"}`},
		{"draft", `{"schema":"library","id":"go-new","text":"a\nb\nc"}`},
		{"draft", `{"schema":"library","id":"go-new","text":"a","expect":[]}`},
		{"draft", `{"schema":"runtime","id":"../x","text":"x"}`},
	} {
		t.Run(tc.path, func(t *testing.T) {
			postJSONForTest(t, h, base+tc.path, json.RawMessage(tc.body), 400)
		})
	}
	for path, code := range map[string]int{"draft": 405, "gate": 405, "score": 405, "bad": 404} {
		res := httptest.NewRecorder()
		h.ServeHTTP(res, httptest.NewRequest(http.MethodGet, base+path, nil))
		if res.Code != code {
			t.Errorf("%s got %d", path, res.Code)
		}
	}
}
