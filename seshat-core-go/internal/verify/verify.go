package verify

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"slices"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func readLog(path string) ([]string, error) {
	data, err := readFile(path)
	if err != nil {
		return nil, err
	}
	return logLines(data)
}

func diffSide(path, service string, sch schema.EventSchema) (counts, error) {
	if path == "" {
		return nil, nil
	}
	lines, err := readLog(path)
	if err != nil {
		return nil, err
	}
	return observe(lines, service, sch), nil
}

func Diff(baseline, candidate, service string, baseSchema, nextSchema schema.EventSchema) (Report, error) {
	return Contract(nil).Diff(baseline, candidate, service, baseSchema, nextSchema)
}

func (c Contract) Diff(baseline, candidate, service string, baseSchema, nextSchema schema.EventSchema) (Report, error) {
	report := newReport("diff")
	report.pending = maps.Clone(c)
	for _, sch := range []schema.EventSchema{baseSchema, nextSchema} {
		if err := validateLabels(sch); err != nil {
			return report, err
		}
	}
	if !validService(service) {
		return report, errors.New("invalid service")
	}
	base, err := index(baseline, false)
	if err != nil {
		return report, fmt.Errorf("baseline: %w", err)
	}
	next, err := index(candidate, false)
	if err != nil {
		return report, fmt.Errorf("candidate: %w", err)
	}
	if (base[""] == "") != (next[""] == "") {
		return report, errors.New("compare two files or two directories")
	}
	ids := maps.Clone(base)
	maps.Copy(ids, next)
	for _, id := range slices.Sorted(maps.Keys(ids)) {
		before, err := diffSide(base[id], service, baseSchema)
		if err != nil {
			return report, fmt.Errorf("baseline %s: %w", id, err)
		}
		after, err := diffSide(next[id], service, nextSchema)
		if err != nil {
			return report, fmt.Errorf("candidate %s: %w", id, err)
		}
		if len(before) == 0 && len(after) == 0 {
			return report, fmt.Errorf("%s: no events to compare", id)
		}
		if id == "" {
			id = "single"
		}
		report.compare(id, before, after)
	}
	return report.finish(), nil
}

// Replay always gets expectations from the reviewed incident. A candidate
// recording may replace its inputs but must never supply its own verdict.
func Replay(path, candidate string, sch schema.EventSchema) (Report, error) {
	return Contract(nil).Replay(path, candidate, sch)
}

func (c Contract) Replay(path, candidate string, sch schema.EventSchema) (Report, error) {
	report := newReport("replay")
	report.pending = maps.Clone(c)
	if err := validateLabels(sch); err != nil {
		return report, err
	}
	files, err := index(path, true)
	if err != nil {
		return report, err
	}
	var logs map[string]string
	if candidate != "" {
		logs, err = index(candidate, false)
		if err != nil {
			return report, fmt.Errorf("candidate: %w", err)
		}
		if logs[""] != "" && len(files) != 1 {
			return report, errors.New("multiple incidents require a candidate directory")
		}
	}
	seen := map[string]bool{}
	for _, key := range slices.Sorted(maps.Keys(files)) {
		in, err := readIncident(files[key])
		if err != nil {
			if key == "" {
				return report, fmt.Errorf("incident: %w", err)
			}
			return report, fmt.Errorf("incident %s: %w", key, err)
		}
		if seen[in.ID] {
			return report, fmt.Errorf("duplicate incident %s", in.ID)
		}
		seen[in.ID] = true
		expected := asCounts(in.Expect)
		if candidate != "" {
			id := in.ID
			if logs[""] != "" {
				id = ""
			}
			if logs[id] == "" {
				report.compare(in.ID, expected, nil)
				continue
			}
			in.Lines, err = readLog(logs[id])
			if err != nil {
				return report, fmt.Errorf("candidate %s: %w", in.ID, err)
			}
			delete(logs, id)
		}
		report.compare(in.ID, expected, observe(in.Lines, in.Service, sch))
	}
	for _, id := range slices.Sorted(maps.Keys(logs)) {
		actual, err := diffSide(logs[id], "", sch)
		if err != nil {
			return report, err
		}
		report.compare(id, nil, actual)
	}
	return report.finish(), nil
}

// Capture writes a draft for human review. Classify the exact sanitized
// representation that will be read back and reject non-reproducible captures.
func Capture(id, service, input, out string, stdin io.Reader, sch schema.EventSchema) error {
	if !safeName(id) || !validService(service) {
		return errors.New("invalid scenario id or service")
	}
	var data []byte
	var err error
	if input == "-" {
		data, err = readBounded(stdin)
	} else {
		data, err = readFile(input)
	}
	if err != nil {
		return err
	}
	lines, err := logLines(data)
	if err != nil {
		return err
	}
	expected := observe(lines, service, sch)
	for i, line := range lines {
		lines[i] = redaction.Redact(line).Sanitized
	}
	if !maps.Equal(expected, observe(lines, service, sch)) {
		return errors.New("sanitization changes the outcome; use a synthetic example")
	}
	in := Incident{Version: 1, ID: id, Service: service, Lines: lines, Expect: expected.minus(nil)}
	if err := in.validate(); err != nil {
		return err
	}
	encoded, err := json.MarshalIndent(in, "", "  ")
	if err != nil {
		return err
	}
	if len(encoded)+1 > maxBytes {
		return errors.New("incident exceeds 8 MiB")
	}
	f, err := os.OpenFile(out, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	_, writeErr := f.Write(append(encoded, '\n'))
	if err := errors.Join(writeErr, f.Close()); err != nil {
		os.Remove(out)
		return err
	}
	return nil
}
