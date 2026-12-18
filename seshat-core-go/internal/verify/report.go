// Package verify compares the outcomes of named scenarios using the runtime classifier.
package verify

import (
	"fmt"
	"maps"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/ingestion"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

// Signal includes only reproducible dimensions. Never put log text, timestamps,
// generated IDs or the classifier's free-form diagnostics in a CI report.
type Signal struct {
	EventType    string          `json:"eventType"`
	Severity     schema.Severity `json:"severity"`
	Service      string          `json:"service"`
	Component    string          `json:"component"`
	HTTPStatus   int             `json:"httpStatus,omitempty"`
	HasDuration  bool            `json:"hasDuration,omitempty"`
	HasEventTime bool            `json:"hasEventTime,omitempty"`
	ParseErrors  string          `json:"parseErrors,omitempty"`
	Masks        string          `json:"masks,omitempty"`
}

type Count struct {
	Signal
	Count int `json:"count"`
}

type Incident struct {
	Version int      `json:"version"`
	ID      string   `json:"id"`
	Service string   `json:"service,omitempty"`
	Lines   []string `json:"lines"`
	Expect  []Count  `json:"expect"`
}

type Change struct {
	ID        string      `json:"id"`
	Status    string      `json:"status"`
	Lost      []Count     `json:"lost,omitempty"`
	Added     []Count     `json:"added,omitempty"`
	Forbidden []Count     `json:"forbidden,omitempty"`
	Bounds    *countRange `json:"bounds,omitempty"`
}

type Report struct {
	Mode           string         `json:"mode"`
	Passed         bool           `json:"passed"`
	Scenarios      int            `json:"scenarios"`
	Expected       map[string]int `json:"expected"`
	Actual         map[string]int `json:"actual"`
	ExpectedSeries int            `json:"expectedSeries"`
	ActualSeries   int            `json:"actualSeries"`
	Changes        []Change       `json:"changes"`
	Approved       []Change       `json:"approved,omitempty"`
	pending        Contract
	before, after  map[series]struct{}
}

// Count distinct label sets before the runtime admission budget is applied.
type series struct {
	eventType          string
	severity           schema.Severity
	service, component string
}

type counts map[Signal]int

// A saved record may already be masked. Measure markers in the sanitized
// representation so replay does not depend on running redaction exactly once.
var marker = regexp.MustCompile(`\[REDACTED_(TOKEN|ID|SECRET|EMAIL|IP)\]`)

func signal(r classifier.Result) Signal {
	s := Signal{EventType: r.EventType, Severity: r.Severity, Service: r.Service, Component: r.Component,
		HasDuration: r.DurationMS != nil, HasEventTime: r.EventTime != ""}
	if r.HTTPStatus != nil {
		s.HTTPStatus = *r.HTTPStatus
	}
	errors := slices.Clone(r.ParseErrors)
	slices.Sort(errors)
	s.ParseErrors = strings.Join(errors, ",")
	masks := map[string]int{}
	for _, m := range marker.FindAllStringSubmatch(r.SanitizedLog, -1) {
		masks[m[1]]++
	}
	var parts []string
	for _, name := range slices.Sorted(maps.Keys(masks)) {
		parts = append(parts, name+"="+strconv.Itoa(masks[name]))
	}
	s.Masks = strings.Join(parts, ",")
	return s
}

func observe(lines []string, service string, sch schema.EventSchema) counts {
	out := counts{}
	for _, line := range lines {
		if item, ok := ingestion.ProcessLine(line, service, sch, nil); ok {
			out[signal(item.Result)]++
		}
	}
	return out
}

func (s Signal) String() string {
	parts := []string{s.EventType, string(s.Severity), "service=" + s.Service, "component=" + strconv.Quote(s.Component)}
	if s.HTTPStatus != 0 {
		parts = append(parts, fmt.Sprintf("httpStatus=%d", s.HTTPStatus))
	}
	if s.HasDuration {
		parts = append(parts, "durationMs")
	}
	if s.HasEventTime {
		parts = append(parts, "eventTime")
	}
	if s.ParseErrors != "" {
		parts = append(parts, "invalid="+s.ParseErrors)
	}
	if s.Masks != "" {
		parts = append(parts, "masks="+s.Masks)
	}
	return strings.Join(parts, " ")
}

// Subtract matching occurrences within a scenario only. Ordering, whitespace
// and volatile values are irrelevant, but duplicate events are significant.
func (a counts) minus(b counts) []Count {
	var result []Count
	for sig, n := range a {
		if d := n - b[sig]; d > 0 {
			result = append(result, Count{sig, d})
		}
	}
	slices.SortFunc(result, func(x, y Count) int { return strings.Compare(x.String(), y.String()) })
	return result
}

func newReport(mode string) Report {
	return Report{Mode: mode, Passed: true, Expected: map[string]int{}, Actual: map[string]int{},
		before: make(map[series]struct{}), after: make(map[series]struct{}), Changes: []Change{}}
}

func (r *Report) compare(id string, expected, actual counts) {
	r.Scenarios++
	for s, n := range expected {
		r.Expected[s.EventType] += n
		r.before[series{s.EventType, s.Severity, s.Service, s.Component}] = struct{}{}
	}
	for s, n := range actual {
		r.Actual[s.EventType] += n
		r.after[series{s.EventType, s.Severity, s.Service, s.Component}] = struct{}{}
	}
	r.ExpectedSeries, r.ActualSeries = len(r.before), len(r.after)
	status := "changed"
	if rule, ok := r.pending[id]; ok {
		delete(r.pending, id)
		if rule.check != nil {
			change := rule.check.evaluate(expected, actual)
			if change.Status == "approved" {
				if len(change.Lost)+len(change.Added) > 0 {
					r.Approved = append(r.Approved, change)
				}
			} else {
				r.Changes = append(r.Changes, change)
				r.Passed = false
			}
			return
		}
		from, to := asCounts(rule.transition.From), asCounts(rule.transition.To)
		switch {
		case !maps.Equal(expected, from):
			status = "baseline_mismatch"
			expected, actual = from, expected
		case maps.Equal(actual, to):
			r.Approved = append(r.Approved, Change{ID: id, Status: "approved", Lost: expected.minus(actual), Added: actual.minus(expected)})
			return
		default:
			status = "candidate_mismatch"
			expected = to
		}
	} else if expected == nil {
		status = "new"
	} else if actual == nil {
		status = "missing"
	} else if maps.Equal(expected, actual) {
		return
	}
	change := Change{ID: id, Status: status, Lost: expected.minus(actual), Added: actual.minus(expected)}
	r.Changes = append(r.Changes, change)
	r.Passed = false
}

func (r Report) String() string {
	var b strings.Builder
	verdict := "PASS"
	if !r.Passed {
		verdict = "FAIL"
	}
	fmt.Fprintf(&b, "%s %s — %d scenarios, %d differences\n", verdict, r.Mode, r.Scenarios, len(r.Changes))
	fmt.Fprintf(&b, "Distinct event label sets: %d -> %d\n", r.ExpectedSeries, r.ActualSeries)
	if len(r.Approved) > 0 {
		fmt.Fprintf(&b, "Approved changes: %d\n", len(r.Approved))
	}
	if !r.Passed && maps.Equal(r.Expected, r.Actual) {
		fmt.Fprintln(&b, "Event totals match, but individual scenario checks failed.")
	}
	for _, change := range slices.Concat(r.Approved, r.Changes) {
		fmt.Fprintf(&b, "\n%s [%s]\n", change.ID, change.Status)
		if bound := change.Bounds; bound != nil {
			fmt.Fprintf(&b, "  required %d..%d x %s\n", bound.Min, bound.Max, bound.Signal)
		}
		for _, row := range change.Forbidden {
			fmt.Fprintf(&b, "  forbidden %d x %s\n", row.Count, row.Signal)
		}
		for _, row := range change.Lost {
			fmt.Fprintf(&b, "  - %d x %s\n", row.Count, row.Signal)
		}
		for _, row := range change.Added {
			fmt.Fprintf(&b, "  + %d x %s\n", row.Count, row.Signal)
		}
	}
	return b.String()
}
