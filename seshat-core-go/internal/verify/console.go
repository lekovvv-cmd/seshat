package verify

import (
	"fmt"
	"path/filepath"
	"slices"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

type ConsoleCase struct {
	Stack    string   `json:"stack"`
	Kind     string   `json:"kind"`
	Incident Incident `json:"incident"`
}

func (lib Library) Catalog() []ConsoleCase {
	out := make([]ConsoleCase, 0, len(lib.Cases))
	for _, c := range lib.Cases {
		out = append(out, ConsoleCase{c.Stack, c.Kind, c.incident})
	}
	return out
}

type recording struct {
	Name string `json:"name"`
	Text string `json:"text"`
}

type runRequest struct {
	Schema string        `json:"schema"`
	Stack  string        `json:"stack"`
	Files  []recording   `json:"files"`
	Review *string       `json:"review"`
	Extra  []ConsoleCase `json:"extra"`
}

func (lib *Library) selectSchema(source string, runtime schema.EventSchema) error {
	switch source {
	case "library":
		return nil
	case "runtime":
		lib.Schema = runtime
		lib.schemaSource = "runtime"
		return validateLabels(runtime)
	default:
		return fmt.Errorf("select the library or runtime schema")
	}
}

// Console requests never resolve user-provided paths or update the runtime.
func (lib Library) ConsoleRun(mode string, data []byte, runtime schema.EventSchema, maxLine, maxBatch int) (any, error) {
	var req runRequest
	if err := decodeJSON(data, "verification request", &req); err != nil {
		return nil, err
	}
	if err := lib.selectSchema(req.Schema, runtime); err != nil {
		return nil, err
	}
	if len(req.Extra) > 20 || len(req.Files) > len(lib.Cases)+len(req.Extra) {
		return nil, fmt.Errorf("too many scenarios or recordings")
	}
	if len(req.Extra) > 0 {
		lib.Cases = slices.Clip(lib.Cases)
		lib.source = "workspace"
		seen := map[string]bool{}
		for _, c := range lib.Cases {
			seen[strings.ToLower(c.ID)] = true
		}
		for _, c := range req.Extra {
			in := c.Incident
			key := strings.ToLower(in.ID)
			if seen[key] || !safeName(c.Stack) || in.validate() != nil || len(in.Lines) > min(maxBatch, 20) ||
				(c.Kind != "fault" && c.Kind != "control") || (c.Kind == "fault") != (alarmCount(in.Expect) > 0) {
				return nil, fmt.Errorf("invalid or duplicate workspace incident")
			}
			for _, line := range in.Lines {
				if len(line) > maxLine || redaction.Redact(line).Sanitized != line {
					return nil, fmt.Errorf("expected sanitized incident lines")
				}
			}
			seen[key] = true
			lib.Cases = append(lib.Cases, Scenario{ID: in.ID, Stack: c.Stack, Kind: c.Kind, incident: in})
		}
	}
	var logs map[string]string
	inputs := map[string][]string{}
	if req.Files != nil {
		logs = map[string]string{}
		remaining := min(maxBatch, 500)
		for _, file := range req.Files {
			ext := filepath.Ext(file.Name)
			id := strings.TrimSuffix(file.Name, ext)
			if !safeName(id) || (ext != ".txt" && ext != ".log") || logs[id] != "" {
				return nil, fmt.Errorf("use unique scenario names with .txt or .log extensions")
			}
			lines, err := logLines([]byte(file.Text))
			if err != nil {
				return nil, err
			}
			remaining -= len(lines)
			if remaining < 0 {
				return nil, fmt.Errorf("recordings exceed the console batch limit")
			}
			for _, line := range lines {
				if len(line) > maxLine {
					return nil, fmt.Errorf("recording line too long")
				}
			}
			logs[id] = file.Name
			inputs[file.Name] = lines
		}
	}
	run := func(l Library) (ScoreReport, error) {
		return l.score(ScoreOptions{Stack: req.Stack}, logs, func(name string) ([]string, error) { return inputs[name], nil })
	}
	if mode == "score" && req.Review == nil {
		return run(lib)
	}
	if mode != "gate" || logs == nil || req.Stack != "" {
		return nil, fmt.Errorf("gate needs candidate files and the full catalog, reviews require gate mode")
	}
	var doc *releaseReview
	if req.Review != nil {
		doc = new(releaseReview)
		if err := decodeJSON([]byte(*req.Review), "release review", doc); err != nil {
			return nil, err
		}
	}
	return lib.gate(doc, run)
}

type Preview struct {
	Kind     string   `json:"kind"`
	Incident Incident `json:"incident"`
	Actual   []Count  `json:"actual"`
	Passed   bool     `json:"passed"`
}

func (lib Library) Preview(data []byte, runtime schema.EventSchema, maxLine, maxBatch int) (Preview, error) {
	var req struct {
		Schema  string  `json:"schema"`
		ID      string  `json:"id"`
		Service string  `json:"service"`
		Text    string  `json:"text"`
		Expect  []Count `json:"expect"`
	}
	var result Preview
	if err := decodeJSON(data, "incident draft", &req); err != nil {
		return result, err
	}
	if err := lib.selectSchema(req.Schema, runtime); err != nil {
		return result, err
	}
	if !safeName(req.ID) || !validService(req.Service) {
		return result, fmt.Errorf("use a non-sensitive scenario ID and service name")
	}
	lines, err := logLines([]byte(req.Text))
	if err != nil || len(lines) == 0 || len(lines) > min(20, maxBatch) {
		return result, fmt.Errorf("use 1 to 20 nonblank synthetic lines within the runtime limits")
	}
	for _, line := range lines {
		if len(line) > maxLine {
			return result, fmt.Errorf("line exceeds the runtime limit")
		}
	}
	before := observe(lines, req.Service, lib.Schema)
	for i, line := range lines {
		lines[i] = redaction.Redact(line).Sanitized
	}
	for _, line := range lines {
		if len(line) > maxLine || redaction.Redact(line).Sanitized != line {
			return result, fmt.Errorf("masked line cannot be replayed within the runtime limits")
		}
	}
	after := observe(lines, req.Service, lib.Schema)
	if len(before.minus(after))+len(after.minus(before)) > 0 {
		return result, fmt.Errorf("masking changed the classification, use a synthetic example")
	}
	result.Actual = after.minus(nil)
	if req.Expect == nil {
		req.Expect = result.Actual
	}
	result.Incident = Incident{Version: 1, ID: req.ID, Service: req.Service, Lines: lines, Expect: req.Expect}
	if err := result.Incident.validate(); err != nil {
		return Preview{}, err
	}
	result.Kind = "control"
	if alarmCount(req.Expect) > 0 {
		result.Kind = "fault"
	}
	expected := asCounts(req.Expect)
	result.Passed = len(expected.minus(after))+len(after.minus(expected)) == 0
	return result, nil
}
