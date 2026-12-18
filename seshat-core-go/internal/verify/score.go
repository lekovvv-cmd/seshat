package verify

import (
	"fmt"
	"path/filepath"
	"strings"
)

type ScoreOptions struct {
	Candidate, Stack, ID string
}

type Finding struct {
	Scenario
	Input     string  `json:"input"`
	Candidate string  `json:"candidate,omitempty"`
	Status    string  `json:"status"`
	Lost      []Count `json:"lost,omitempty"`
	Added     []Count `json:"added,omitempty"`
}

// Detection measures fault scenarios. A second signal never compensates for
// a missing one elsewhere. Only controls contribute to false alarms.
type ScoreReport struct {
	Library        string    `json:"library"`
	Schema         string    `json:"schema"`
	Inputs         string    `json:"inputs"`
	Passed         bool      `json:"passed"`
	Scenarios      int       `json:"scenarios"`
	Tested         int       `json:"tested"`
	Untested       int       `json:"untested"`
	Faults         int       `json:"faults"`
	TestedFaults   int       `json:"testedFaults"`
	Detected       int       `json:"detected"`
	Missed         int       `json:"missed"`
	TestedControls int       `json:"testedControls"`
	FalseAlarms    int       `json:"falseAlarms"`
	DetectionRate  *float64  `json:"detectionRate"`
	Results        []Finding `json:"results"`
}

func (lib Library) Score(opts ScoreOptions) (ScoreReport, error) {
	var logs map[string]string
	if opts.Candidate != "" {
		var err error
		logs, err = indexFiles(opts.Candidate, false, true)
		if err != nil {
			return ScoreReport{}, fmt.Errorf("candidate: %w", err)
		}
	}
	return lib.score(opts, logs, readLog)
}

func (lib Library) score(opts ScoreOptions, logs map[string]string, read func(string) ([]string, error)) (ScoreReport, error) {
	r := ScoreReport{Passed: true, Library: lib.source, Schema: lib.schemaSource, Inputs: "reviewed"}
	if logs != nil {
		r.Inputs = "candidate"
		if logs[""] != "" {
			return r, fmt.Errorf("candidate must be a directory")
		}
		known := map[string]bool{}
		for _, c := range lib.Cases {
			known[c.ID] = true
		}
		for id := range logs {
			if !known[id] {
				return r, fmt.Errorf("candidate %s is absent from the catalog", id)
			}
		}
	}
	for _, c := range lib.Cases {
		if (opts.Stack != "" && c.Stack != opts.Stack) || (opts.ID != "" && c.ID != opts.ID) {
			continue
		}
		f := Finding{Scenario: c, Input: "incidents/" + c.ID + ".json"}
		r.Scenarios++
		if c.Kind == "fault" {
			r.Faults++
		}
		lines := c.incident.Lines
		if logs != nil {
			path, ok := logs[c.ID]
			if !ok {
				f.Status = "untested"
				r.Untested++
				r.Passed = false
				r.Results = append(r.Results, f)
				continue
			}
			f.Candidate = filepath.Base(path)
			var err error
			lines, err = read(path)
			if err != nil {
				return r, fmt.Errorf("candidate %s: %w", c.ID, err)
			}
		}
		r.Tested++
		expected := asCounts(c.incident.Expect)
		actual := observe(lines, c.incident.Service, lib.Schema)
		f.Lost = expected.minus(actual)
		f.Added = actual.minus(expected)
		if len(f.Lost)+len(f.Added) > 0 {
			r.Passed = false
		}
		if c.Kind == "fault" {
			r.TestedFaults++
			f.Status = "detected"
			for _, v := range f.Lost {
				if isAlarm(v.Signal) {
					f.Status = "missed"
					break
				}
			}
			if f.Status == "detected" {
				r.Detected++
			} else {
				r.Missed++
			}
		} else {
			r.TestedControls++
			f.Status = "clean"
			if len(f.Lost)+len(f.Added) > 0 {
				f.Status = "changed"
			}
			for _, v := range f.Added {
				if isAlarm(v.Signal) {
					f.Status = "false_alarm"
					r.FalseAlarms++
					break
				}
			}
		}
		r.Results = append(r.Results, f)
	}
	if r.Scenarios == 0 {
		return r, fmt.Errorf("no scenarios match the selection")
	}
	if r.TestedFaults > 0 {
		rate := float64(r.Detected) / float64(r.TestedFaults)
		r.DetectionRate = &rate
	}
	return r, nil
}

func (r ScoreReport) String() string {
	var b strings.Builder
	rate := "n/a"
	if r.DetectionRate != nil {
		rate = fmt.Sprintf("%.1f%%", (*r.DetectionRate)*100)
	}
	verdict := "FAIL"
	if r.Passed {
		verdict = "PASS"
	}
	fmt.Fprintf(&b, "%s monitoring score %s (%d/%d tested faults detected, %d missed)\n", verdict, rate, r.Detected, r.TestedFaults, r.Missed)
	fmt.Fprintf(&b, "Library %s, schema %s, inputs %s\n", r.Library, r.Schema, r.Inputs)
	fmt.Fprintf(&b, "Coverage %d/%d scenarios, %d untested. False alarms %d/%d tested controls.\n", r.Tested, r.Scenarios, r.Untested, r.FalseAlarms, r.TestedControls)
	for _, f := range r.Results {
		fmt.Fprintf(&b, "%s [%s] %s", f.ID, f.Status, f.Input)
		if f.Candidate != "" {
			fmt.Fprintf(&b, " <- %s", f.Candidate)
		}
		fmt.Fprintln(&b)
		for _, v := range f.Lost {
			fmt.Fprintf(&b, "  - %d x %s\n", v.Count, v.Signal)
		}
		for _, v := range f.Added {
			fmt.Fprintf(&b, "  + %d x %s\n", v.Count, v.Signal)
		}
	}
	return b.String()
}
