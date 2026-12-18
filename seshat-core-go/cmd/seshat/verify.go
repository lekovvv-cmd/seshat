package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/verify"
)

func verifyCommand(mode string, args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	fs := flag.NewFlagSet(mode, flag.ContinueOnError)
	fs.SetOutput(stderr)
	var baseline, candidate, service, nextSchema, id, input, out, contractPath string
	var asJSON bool
	path := fs.String("schema", "", "YAML schema (default: examples/events.yaml)")
	usage := ""
	switch mode {
	case "diff":
		usage = "diff --baseline before/ --candidate after/ [--candidate-schema next.yaml]"
		fs.StringVar(&baseline, "baseline", "", "baseline log file or directory")
		fs.StringVar(&nextSchema, "candidate-schema", "", "optional replacement schema for the candidate")
	case "replay":
		usage = "replay incident.json|incidents/ [--candidate logs/]"
	case "capture":
		usage = "capture --id scenario --input log.txt --out incident.json"
		fs.StringVar(&id, "id", "", "stable, non-sensitive scenario name")
		fs.StringVar(&input, "input", "", "input file or - for stdin")
		fs.StringVar(&out, "out", "", "new file for the masked incident draft")
	}
	if mode != "capture" {
		fs.StringVar(&contractPath, "contract", "", "reviewed JSON with required scenario transitions")
		fs.StringVar(&candidate, "candidate", "", "candidate log file or flat directory of .txt or .log files")
		fs.BoolVar(&asJSON, "json", false, "emit a machine-readable report")
	}
	if mode != "replay" {
		fs.StringVar(&service, "service", "", "service override")
	}
	fs.Usage = func() {
		fmt.Fprintf(fs.Output(), "Usage: seshat %s [options]\n", usage)
		fs.PrintDefaults()
		fmt.Fprintln(fs.Output(), "Exit codes: 0 pass, 1 differences, 2 invalid input or execution error.")
	}
	if len(args) == 1 && wantsHelp(args) {
		fs.SetOutput(stdout)
		fs.Usage()
		return 0
	}
	if mode == "replay" {
		args = normalizeFlagArgs(args, map[string]bool{"candidate": true, "schema": true, "contract": true})
	}
	if err := fs.Parse(args); err != nil {
		return 2
	}
	if (mode == "replay" && fs.NArg() != 1) || (mode != "replay" && fs.NArg() != 0) ||
		(mode == "diff" && (baseline == "" || candidate == "")) || (mode == "capture" && (id == "" || input == "" || out == "")) {
		fs.Usage()
		return 2
	}
	empty := false
	fs.Visit(func(f *flag.Flag) {
		if f.Value.String() == "" {
			fmt.Fprintf(stderr, "empty --%s\n", f.Name)
			empty = true
		}
	})
	if empty {
		return 2
	}
	fail := func(err error) int { fmt.Fprintln(stderr, err); return 2 }
	loaded, err := schema.LoadSchemaFromFile(*path)
	if err != nil {
		return fail(err)
	}
	var report verify.Report
	var contract verify.Contract
	if contractPath != "" {
		if candidate == "" {
			return fail(fmt.Errorf("--contract requires --candidate"))
		}
		contract, err = verify.LoadContract(contractPath)
		if err != nil {
			return fail(err)
		}
	}
	switch mode {
	case "capture":
		err = verify.Capture(id, service, input, out, stdin, loaded.Schema)
		if err != nil {
			return fail(err)
		}
		fmt.Fprintln(stdout, "Draft saved. Review sanitized lines and expected signals before sharing or using in CI.")
		return 0
	case "replay":
		report, err = contract.Replay(fs.Arg(0), candidate, loaded.Schema)
	case "diff":
		next := loaded
		if nextSchema != "" {
			next, err = schema.LoadSchemaFromFile(nextSchema)
			if err != nil {
				return fail(err)
			}
		}
		report, err = contract.Diff(baseline, candidate, service, loaded.Schema, next.Schema)
	}
	if err != nil {
		return fail(err)
	}
	if asJSON {
		enc := json.NewEncoder(stdout)
		enc.SetIndent("", "  ")
		err = enc.Encode(report)
	} else {
		_, err = io.WriteString(stdout, report.String())
	}
	if err != nil {
		return fail(err)
	}
	if !report.Passed {
		return 1
	}
	return 0
}
