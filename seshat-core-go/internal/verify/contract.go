package verify

import (
	"errors"
	"fmt"
	"maps"
	"slices"
)

type transition struct {
	ID   string  `json:"id"`
	From []Count `json:"from"`
	To   []Count `json:"to"`
}

type countRange struct {
	Signal Signal `json:"signal"`
	Min    int    `json:"min"`
	Max    int    `json:"max"`
}

type check struct {
	ID     string       `json:"id"`
	Forbid []string     `json:"forbid,omitempty"`
	Ranges []countRange `json:"ranges,omitempty"`
}

type rule struct {
	transition *transition
	check      *check
}

// Each scenario may have one required transition or one set of checks.
type Contract map[string]rule

func asCounts(rows []Count) counts {
	out := counts{}
	for _, row := range rows {
		out[row.Signal] = row.Count
	}
	return out
}

func LoadContract(path string) (Contract, error) {
	var doc struct {
		Version     int          `json:"version"`
		Transitions []transition `json:"transitions"`
		Checks      []check      `json:"checks"`
	}
	if err := readJSON(path, "contract", &doc); err != nil {
		return nil, err
	}
	if n := len(doc.Transitions) + len(doc.Checks); doc.Version != 1 || n == 0 || n > maxScenarios {
		return nil, errors.New("expected contract version 1 and 1 to 1000 scenario rules")
	}
	rules := Contract{}
	for i, t := range doc.Transitions {
		if _, dup := rules[t.ID]; dup || !safeName(t.ID) {
			return nil, fmt.Errorf("invalid or duplicate transition id at row %d", i+1)
		}
		for _, side := range [][]Count{t.From, t.To} {
			if err := validateCounts(t.ID, side, 0); err != nil {
				return nil, err
			}
		}
		if maps.Equal(asCounts(t.From), asCounts(t.To)) {
			return nil, fmt.Errorf("%s: transition must change a signal", t.ID)
		}
		rules[t.ID] = rule{transition: &t}
	}
	for i, c := range doc.Checks {
		if _, dup := rules[c.ID]; dup || !safeName(c.ID) || len(c.Forbid)+len(c.Ranges) == 0 || len(c.Forbid) > maxLines {
			return nil, fmt.Errorf("invalid, duplicate or empty check at row %d", i+1)
		}
		denied := map[string]bool{}
		for _, name := range c.Forbid {
			if !eventRE.MatchString(name) || denied[name] {
				return nil, fmt.Errorf("%s: invalid or duplicate forbidden event", c.ID)
			}
			denied[name] = true
		}
		var minima []Count
		for _, bound := range c.Ranges {
			if denied[bound.Signal.EventType] || bound.Max < bound.Min || bound.Max > maxLines {
				return nil, fmt.Errorf("%s: invalid or forbidden count range", c.ID)
			}
			minima = append(minima, Count{bound.Signal, bound.Min})
		}
		if len(minima) > 0 {
			if err := validateCounts(c.ID, minima, 0); err != nil {
				return nil, err
			}
		}
		rules[c.ID] = rule{check: &c}
	}
	return rules, nil
}

// Adjust only counts for exact baseline signals. An absent signal never
// qualifies, and an unrelated added or missing signal still fails the check.
func (c check) evaluate(expected, actual counts) Change {
	change := Change{ID: c.ID, Status: "changed", Lost: expected.minus(actual), Added: actual.minus(expected)}
	denied := map[string]bool{}
	for _, name := range c.Forbid {
		denied[name] = true
	}
	blocked := counts{}
	for s, n := range actual {
		if denied[s.EventType] {
			blocked[s] = n
		}
	}
	if len(blocked) > 0 {
		change.Status = "forbidden"
		change.Forbidden = blocked.minus(nil)
		return change
	}
	if expected == nil {
		change.Status = "new"
		return change
	}
	if actual == nil {
		change.Status = "missing"
		return change
	}
	allowed := maps.Clone(expected)
	for _, bound := range c.Ranges {
		if n := expected[bound.Signal]; n < bound.Min || n > bound.Max {
			change.Status = "range_baseline_mismatch"
			change.Bounds = &bound
			return change
		}
		n := actual[bound.Signal]
		if n < bound.Min || n > bound.Max {
			change.Status = "out_of_range"
			change.Bounds = &bound
			return change
		}
		allowed[bound.Signal] = n
	}
	if maps.Equal(allowed, actual) {
		change.Status = "approved"
	}
	return change
}

func (r *Report) finish() Report {
	for _, id := range slices.Sorted(maps.Keys(r.pending)) {
		r.Changes = append(r.Changes, Change{ID: id, Status: "unobserved"})
		r.Passed = false
	}
	return *r
}
