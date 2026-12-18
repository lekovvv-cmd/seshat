package verify

import (
	"fmt"
	"maps"
	"slices"
	"strings"
)

// GateReport keeps the score relative to the effective release expectations.
// Approved records the exact differences from the original reviewed incidents.
type GateReport struct {
	Mode string `json:"mode"`
	ScoreReport
	ReviewedBy string   `json:"reviewedBy,omitempty"`
	Approved   []Change `json:"approved,omitempty"`
}

type releaseReview struct {
	Version     int          `json:"version"`
	ReviewedBy  string       `json:"reviewedBy"`
	Reason      string       `json:"reason"`
	Transitions []transition `json:"transitions"`
}

func alarmCount(rows []Count) int {
	n := 0
	for _, row := range rows {
		if isAlarm(row.Signal) {
			n += row.Count
		}
	}
	return n
}

// A release review can change the expected signal, but cannot turn off a
// required alarm or make an alarm on a healthy control acceptable.
func (lib Library) withReview(doc releaseReview) (Library, string, []Change, error) {
	if doc.Version != 1 || !safeName(doc.ReviewedBy) || strings.TrimSpace(doc.Reason) == "" ||
		len(doc.Transitions) == 0 || len(doc.Transitions) > len(lib.Cases) {
		return lib, "", nil, fmt.Errorf("expected review version 1, reviewer, reason and exact transitions")
	}
	indexes := make(map[string]int, len(lib.Cases))
	for i, c := range lib.Cases {
		indexes[c.ID] = i
	}
	// Never mutate the library held by the caller, including on failed reviews.
	lib.Cases = slices.Clone(lib.Cases)
	var changes []Change
	for _, t := range doc.Transitions {
		index, ok := indexes[t.ID]
		if !ok {
			return lib, "", nil, fmt.Errorf("unknown or duplicate review scenario")
		}
		delete(indexes, t.ID)
		c := &lib.Cases[index]
		for _, rows := range [][]Count{t.From, t.To} {
			if err := validateCounts(t.ID, rows, 0); err != nil {
				return lib, "", nil, err
			}
		}
		from, to := asCounts(t.From), asCounts(t.To)
		if !maps.Equal(from, asCounts(c.incident.Expect)) || maps.Equal(from, to) {
			return lib, "", nil, fmt.Errorf("%s: review must change the exact current expectation", t.ID)
		}
		if alarmCount(t.To) < alarmCount(t.From) || (c.Kind == "control" && alarmCount(t.To) > 0) {
			return lib, "", nil, fmt.Errorf("%s: review would remove a required alarm or allow a false alarm", t.ID)
		}
		c.incident.Expect = t.To
		changes = append(changes, Change{ID: t.ID, Status: "approved", Lost: from.minus(to), Added: to.minus(from)})
	}
	return lib, doc.ReviewedBy, changes, nil
}

func (lib Library) Gate(candidate, review string) (GateReport, error) {
	if candidate == "" {
		return GateReport{}, fmt.Errorf("release gate requires a candidate directory")
	}
	var doc *releaseReview
	if review != "" {
		doc = new(releaseReview)
		if err := readJSON(review, "release review", doc); err != nil {
			return GateReport{}, err
		}
	}
	return lib.gate(doc, func(l Library) (ScoreReport, error) { return l.Score(ScoreOptions{Candidate: candidate}) })
}

func (lib Library) gate(doc *releaseReview, run func(Library) (ScoreReport, error)) (GateReport, error) {
	r := GateReport{Mode: "gate"}
	var proposed []Change
	var err error
	if doc != nil {
		lib, r.ReviewedBy, proposed, err = lib.withReview(*doc)
		if err != nil {
			return r, err
		}
	}
	score, err := run(lib)
	if err != nil {
		return r, err
	}
	if score.Faults == 0 || score.Faults == score.Scenarios {
		return r, fmt.Errorf("release gate requires both faults and healthy controls")
	}
	r.ScoreReport = score
	if len(proposed) > 0 {
		matched := map[string]bool{}
		for _, f := range r.Results {
			matched[f.ID] = f.Status != "untested" && len(f.Lost)+len(f.Added) == 0
		}
		for _, change := range proposed {
			if matched[change.ID] {
				r.Approved = append(r.Approved, change)
			}
		}
	}
	return r, nil
}

func (r GateReport) String() string {
	var b strings.Builder
	decision := "BLOCK"
	if r.Passed {
		decision = "ALLOW"
	}
	fmt.Fprintf(&b, "%s release\n", decision)
	if r.ReviewedBy != "" {
		fmt.Fprintf(&b, "Reviewed by %s, %d matching transitions\n", r.ReviewedBy, len(r.Approved))
		for _, change := range r.Approved {
			fmt.Fprintf(&b, "  %s [approved]\n", change.ID)
			for _, v := range change.Lost {
				fmt.Fprintf(&b, "    - %d x %s\n", v.Count, v.Signal)
			}
			for _, v := range change.Added {
				fmt.Fprintf(&b, "    + %d x %s\n", v.Count, v.Signal)
			}
		}
	}
	b.WriteString(r.ScoreReport.String())
	return b.String()
}
