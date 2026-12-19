package verify

import "fmt"

// Quickstart swaps two complete recordings. Aggregate signals stay the same
// while the per-incident gate must catch both mistakes. No files are read.
func (lib Library) Quickstart(step string) (GateReport, error) {
	if step != "broken" && step != "restored" {
		return GateReport{}, fmt.Errorf("choose broken or restored")
	}
	const fault, control = "go-deadline", "go-healthy"
	logs := make(map[string]string, len(lib.Cases))
	inputs := make(map[string][]string, len(lib.Cases))
	for _, c := range lib.Cases {
		name := c.ID + ".txt"
		logs[c.ID] = name
		inputs[name] = c.incident.Lines
		if (c.ID == fault || c.ID == control) && c.incident.Service != "go" {
			return GateReport{}, fmt.Errorf("quickstart requires Go recordings")
		}
	}
	if logs[fault] == "" || logs[control] == "" {
		return GateReport{}, fmt.Errorf("quickstart recordings missing")
	}
	if step == "broken" {
		a, b := logs[fault], logs[control]
		inputs[a], inputs[b] = inputs[b], inputs[a]
	}
	report, err := lib.gate(nil, func(l Library) (ScoreReport, error) {
		return l.score(ScoreOptions{}, logs, func(name string) ([]string, error) { return inputs[name], nil })
	})
	if err != nil {
		return GateReport{}, err
	}
	report.Inputs = "quickstart-" + step
	// Never teach a successful recovery if the reference suite itself regressed.
	if step == "restored" && report.Passed {
		return report, nil
	}
	if step == "broken" && !report.Passed && report.Missed == 1 && report.FalseAlarms == 1 && report.Untested == 0 {
		changes := map[string]string{}
		for _, f := range report.Results {
			if len(f.Lost)+len(f.Added) > 0 {
				changes[f.ID] = f.Status
			}
		}
		if len(changes) == 2 && changes[fault] == "missed" && changes[control] == "false_alarm" {
			return report, nil
		}
	}
	return GateReport{}, fmt.Errorf("unexpected quickstart result for %s recordings", step)
}
