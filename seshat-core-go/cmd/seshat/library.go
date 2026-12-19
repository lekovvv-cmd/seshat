package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/verify"
)

func libraryCommand(mode string, args []string, stdout, stderr io.Writer) int {
	fs := flag.NewFlagSet(mode, flag.ContinueOnError)
	fs.SetOutput(stderr)
	asJSON := fs.Bool("json", false, "write machine-readable output")
	var out, dir, path, review string
	var opts verify.ScoreOptions
	if mode == "score" || mode == "gate" {
		fs.StringVar(&dir, "library", "", "directory with catalog.json, events.yaml and incidents (default: embedded)")
		fs.StringVar(&path, "schema", "", "test another YAML schema against the reviewed expectations")
		if mode == "gate" {
			fs.StringVar(&opts.Candidate, "candidate", "", "required directory of .txt or .log recordings")
			fs.StringVar(&review, "review", "", "reviewed exact transitions for this release")
		} else {
			fs.StringVar(&opts.Candidate, "candidate", "", "directory of .txt or .log recordings (default: reviewed inputs)")
			fs.StringVar(&opts.Stack, "stack", "", "select one stack")
			fs.StringVar(&opts.ID, "id", "", "reproduce one scenario")
		}
	} else if mode == "library" {
		fs.StringVar(&out, "out", "", "export the bundled suite and recordings into a new directory")
	}
	fs.Usage = func() {
		fmt.Fprintf(fs.Output(), "Usage: seshat %s [options]\n", mode)
		fs.PrintDefaults()
		if mode == "quickstart" {
			fmt.Fprintln(fs.Output(), "Rehearse a blocked release and recovery offline. Exit 0 when both checks behave as expected, 2 on error.")
		} else if mode != "library" {
			fmt.Fprintln(fs.Output(), "Exit codes: 0 exact match, 1 changes or untested cases, 2 invalid input or execution error.")
		}
	}
	if len(args) == 1 && wantsHelp(args) {
		fs.SetOutput(stdout)
		fs.Usage()
		return 0
	}
	if err := fs.Parse(args); err != nil {
		return 2
	}
	fail := func(err error) int { fmt.Fprintln(stderr, err); return 2 }
	if fs.NArg() != 0 {
		return fail(fmt.Errorf("unexpected positional argument"))
	}
	empty := ""
	fs.Visit(func(f *flag.Flag) {
		if f.Value.String() == "" {
			empty = f.Name
		}
	})
	if empty != "" {
		return fail(fmt.Errorf("empty --%s", empty))
	}
	lib, err := verify.LoadLibrary(dir, path)
	if err != nil {
		return fail(err)
	}
	enc := json.NewEncoder(stdout)
	enc.SetIndent("", "  ")
	if mode == "quickstart" {
		broken, err := lib.Quickstart("broken")
		if err != nil {
			return fail(err)
		}
		restored, err := lib.Quickstart("restored")
		if err != nil {
			return fail(err)
		}
		if *asJSON {
			err = enc.Encode(map[string]verify.GateReport{"broken": broken, "restored": restored})
		} else {
			_, err = fmt.Fprintf(stdout, `Synthetic release rehearsal (offline)
1. Swap the Go deadline and healthy recordings. The event totals stay the same.
   BLOCK   %d/%d faults detected, %d missed, %d false alarm
   go-deadline lost GO_DEADLINE. go-healthy raised it on a healthy request.
2. Restore the recordings and run the same gate again.
   ALLOW   %d/%d faults detected, %d clean controls, %d/%d tested

Try your own synthetic recordings next.
  seshat library --out trial
  Replace files in trial/candidate and keep the reviewed incidents unchanged.
  seshat gate --library trial --candidate trial/candidate
`, broken.Detected, broken.Faults, broken.Missed, broken.FalseAlarms, restored.Detected, restored.Faults, restored.TestedControls, restored.Tested, restored.Scenarios)
		}
		if err != nil {
			return fail(err)
		}
		return 0
	}
	if mode == "library" {
		if out != "" {
			if err := verify.ExportLibrary(out); err != nil {
				return fail(err)
			}
		}
		if *asJSON {
			err = enc.Encode(lib.Cases)
		} else {
			for _, c := range lib.Cases {
				if _, err = fmt.Fprintf(stdout, "%-14s %-8s %s\n", c.Stack, c.Kind, c.ID); err != nil {
					return fail(err)
				}
			}
			if out != "" {
				_, err = fmt.Fprintln(stdout, "Exported catalog, schema, incidents and candidate recordings.")
			}
		}
		if err != nil {
			return fail(err)
		}
		return 0
	}
	var report fmt.Stringer
	var passed bool
	if mode == "gate" {
		gate, err := lib.Gate(opts.Candidate, review)
		if err != nil {
			return fail(err)
		}
		report, passed = gate, gate.Passed
	} else {
		score, err := lib.Score(opts)
		if err != nil {
			return fail(err)
		}
		report, passed = score, score.Passed
	}
	if *asJSON {
		err = enc.Encode(report)
	} else {
		_, err = io.WriteString(stdout, report.String())
	}
	if err != nil {
		return fail(err)
	}
	if !passed {
		return 1
	}
	return 0
}
