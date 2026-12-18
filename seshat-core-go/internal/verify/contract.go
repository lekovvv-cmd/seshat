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

// Contract only permits complete, required transitions for named scenarios.
// No rule can authorize losing a scenario or all its signals.
type Contract map[string]transition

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
	}
	if err := readJSON(path, "contract", &doc); err != nil {
		return nil, err
	}
	if doc.Version != 1 || len(doc.Transitions) == 0 || len(doc.Transitions) > maxScenarios {
		return nil, errors.New("expected contract version 1 and 1 to 1000 transitions")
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
		rules[t.ID] = t
	}
	return rules, nil
}

func (r *Report) finish() Report {
	for _, id := range slices.Sorted(maps.Keys(r.pending)) {
		r.Changes = append(r.Changes, Change{ID: id, Status: "unobserved"})
		r.Passed = false
	}
	return *r
}
