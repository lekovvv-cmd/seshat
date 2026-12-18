package verify

import (
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

const (
	maxLine      = 16384
	maxBytes     = 8 << 20
	maxLines     = 10000
	maxScenarios = 1000
)

var (
	nameRE    = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$`)
	serviceRE = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
	eventRE   = regexp.MustCompile(`^[A-Z][A-Z0-9_]*$`)
	maskRE    = regexp.MustCompile(`^(EMAIL|ID|IP|SECRET|TOKEN)=[1-9][0-9]{0,4}$`)
	fieldRE   = regexp.MustCompile(`^(durationMs|eventTime|httpStatus)$`)
)

func safeName(s string) bool { return nameRE.MatchString(s) && redaction.Redact(s).Sanitized == s }
func validService(s string) bool {
	return s == "" || (serviceRE.MatchString(s) && redaction.Redact(s).Sanitized == s)
}

// Index flat directories explicitly. A typo or an empty directory must not
// produce a successful check of zero scenarios.
func index(path string, incidents bool) (map[string]string, error) {
	return indexFiles(path, incidents, false)
}

// Score distinguishes a missing recording from a recording with zero events.
// Diff and Replay still reject empty directories.
func indexFiles(path string, incidents, allowEmpty bool) (map[string]string, error) {
	info, err := os.Lstat(path)
	if err != nil {
		return nil, err
	}
	// The empty key is reserved for an explicitly selected file.
	if info.Mode().IsRegular() {
		return map[string]string{"": path}, nil
	}
	if !info.IsDir() {
		return nil, errors.New("expected a regular file or directory")
	}
	entries, err := os.ReadDir(path)
	if err != nil {
		return nil, err
	}
	out := map[string]string{}
	for _, entry := range entries {
		ext := filepath.Ext(entry.Name())
		if (incidents && ext != ".json") || (!incidents && ext != ".log" && ext != ".txt") {
			continue
		}
		id := strings.TrimSuffix(entry.Name(), ext)
		if !safeName(id) || !entry.Type().IsRegular() {
			return nil, errors.New("invalid scenario filename or non-regular file")
		}
		if _, ok := out[id]; ok {
			return nil, fmt.Errorf("duplicate scenario %s", id)
		}
		out[id] = filepath.Join(path, entry.Name())
	}
	if (!allowEmpty && len(out) == 0) || len(out) > maxScenarios {
		return nil, fmt.Errorf("expected 1 to %d scenario files", maxScenarios)
	}
	return out, nil
}

func readFile(path string) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return readBounded(f)
}

func readBounded(r io.Reader) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(r, maxBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxBytes || !utf8.Valid(data) {
		return nil, errors.New("expected UTF-8 data up to 8 MiB per file")
	}
	return bytes.TrimPrefix(data, []byte{0xef, 0xbb, 0xbf}), nil
}

func logLines(data []byte) ([]string, error) {
	var lines []string
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if len(scanner.Bytes()) > maxLine || (line != "" && len(lines) >= maxLines) {
			return nil, errors.New("log exceeds 10000 records or 16384 bytes per line")
		}
		if line != "" {
			lines = append(lines, line)
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, err
	}
	return lines, nil
}

func readIncident(path string) (Incident, error) {
	var in Incident
	if err := readJSON(path, "incident", &in); err != nil {
		return in, err
	}
	return in, in.validate()
}

func readJSON(path, kind string, target any) error {
	data, err := readFile(path)
	if err != nil {
		return err
	}
	return decodeJSON(data, kind, target)
}

func decodeJSON(data []byte, kind string, target any) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if dec.Decode(target) != nil || dec.Decode(new(any)) != io.EOF {
		return fmt.Errorf("invalid %s JSON, unexpected property or trailing data", kind)
	}
	if !unambiguousValue(json.NewDecoder(bytes.NewReader(data))) {
		return fmt.Errorf("duplicate property or null value in %s JSON", kind)
	}
	return nil
}

// Run after typed decoding has bounded the nesting depth. encoding/json
// otherwise accepts null scalars and lets later case-insensitive keys win.
func unambiguousValue(dec *json.Decoder) bool {
	token, err := dec.Token()
	if err != nil || token == nil {
		return false
	}
	delim, container := token.(json.Delim)
	if !container {
		return true
	}
	seen := map[string]bool{}
	for dec.More() {
		if delim == '{' {
			key, err := dec.Token()
			name, ok := key.(string)
			if err != nil || !ok || seen[strings.ToUpper(name)] {
				return false
			}
			seen[strings.ToUpper(name)] = true
		}
		if !unambiguousValue(dec) {
			return false
		}
	}
	_, err = dec.Token()
	return err == nil
}

func validList(value string, pattern *regexp.Regexp) bool {
	if value == "" {
		return true
	}
	prev := ""
	for item := range strings.SplitSeq(value, ",") {
		name, _, _ := strings.Cut(item, "=")
		if name <= prev || !pattern.MatchString(item) {
			return false
		}
		prev = name
	}
	return true
}

func validComponent(s string) bool {
	return strings.TrimSpace(s) != "" && !strings.ContainsAny(s, "\r\n") && redaction.Redact(s).Sanitized == s
}

// Labels are printed verbatim in reports. Apply the same check to the
// definitions used for classification and to the reviewed expectations.
func validateLabels(sch schema.EventSchema) error {
	for i, event := range sch.Events {
		if !validComponent(event.Component) {
			return fmt.Errorf("unsafe component label in schema event %d", i+1)
		}
	}
	return nil
}

func (in Incident) validate() error {
	if in.Version != 1 || !safeName(in.ID) || !validService(in.Service) {
		return errors.New("expected incident version 1, a valid id and optional service")
	}
	if len(in.Lines) == 0 || len(in.Lines) > maxLines || len(in.Expect) == 0 {
		return fmt.Errorf("%s: expected 1 to 10000 lines and at least one expectation", in.ID)
	}
	for i, line := range in.Lines {
		if len(line) > maxLine || strings.TrimSpace(line) == "" || strings.ContainsAny(line, "\r\n") {
			return fmt.Errorf("%s: invalid line %d", in.ID, i+1)
		}
	}
	return validateCounts(in.ID, in.Expect, len(in.Lines))
}

func validateCounts(id string, rows []Count, lines int) error {
	if len(rows) == 0 {
		return fmt.Errorf("%s: empty expectations", id)
	}
	total := 0
	seen := map[Signal]bool{}
	for i, row := range rows {
		switch row.Severity {
		case schema.SeverityCritical, schema.SeverityHigh, schema.SeverityMedium, schema.SeverityLow, schema.SeverityUnknown:
		default:
			return fmt.Errorf("%s: invalid severity at expectation %d", id, i+1)
		}
		if !eventRE.MatchString(row.EventType) || !validComponent(row.Component) ||
			row.Service == "" || !validService(row.Service) || row.Count < 1 || row.Count > maxLines || seen[row.Signal] ||
			!validList(row.Masks, maskRE) || !validList(row.ParseErrors, fieldRE) ||
			(row.HTTPStatus != 0 && (row.HTTPStatus < 100 || row.HTTPStatus > 599)) {
			return fmt.Errorf("%s: invalid or duplicate expectation %d", id, i+1)
		}
		total += row.Count
		seen[row.Signal] = true
	}
	if total > maxLines || (lines > 0 && total != lines) {
		return fmt.Errorf("%s: expected counts must account for every recorded line within the line limit", id)
	}
	return nil
}
