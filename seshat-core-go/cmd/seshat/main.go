package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/api"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/ingestion"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/parity"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schemaquality"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

func main() {
	if len(os.Args) < 2 || os.Args[1] == "--help" || os.Args[1] == "-h" {
		printHelp()
		return
	}

	var err error
	switch os.Args[1] {
	case "serve":
		err = serve(os.Args[2:])
	case "file":
		err = fileCommand(os.Args[2:])
	case "stdin":
		err = stdinCommand(os.Args[2:])
	case "schema":
		err = schemaCommand(os.Args[2:])
	case "test":
		err = testCommand(os.Args[2:])
	case "unknowns":
		err = unknownsCommand(os.Args[2:])
	default:
		err = fmt.Errorf("unknown command %q", os.Args[1])
	}

	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func printHelp() {
	fmt.Println(`Seshat Go runtime

Usage:
  seshat serve [--addr :8080] [--schema ../examples/events.yaml]
  seshat file <path> [--service billing] [--schema ../examples/events.yaml]
  seshat stdin [--service billing] [--schema ../examples/events.yaml]
  seshat schema validate <path>
  seshat schema lint <path>
  seshat schema coverage <path>
  seshat test <fixture.yaml> [more fixtures...]
  seshat unknowns <logs.txt> --schema <schema.yaml>`)
}

func serve(args []string) error {
	fs := flag.NewFlagSet("serve", flag.ContinueOnError)
	addr := fs.String("addr", ":8080", "HTTP address")
	schemaPath := fs.String("schema", "", "schema path")
	if err := fs.Parse(args); err != nil {
		return err
	}
	return api.Serve(*addr, *schemaPath)
}

func fileCommand(args []string) error {
	fs := flag.NewFlagSet("file", flag.ContinueOnError)
	service := fs.String("service", "", "service override")
	schemaPath := fs.String("schema", "", "schema path")
	if err := fs.Parse(normalizeFlagArgs(args, map[string]bool{"service": true, "schema": true})); err != nil {
		return err
	}
	if fs.NArg() < 1 {
		return fmt.Errorf("file command requires a path")
	}
	lines, err := readLinesFromFile(fs.Arg(0))
	if err != nil {
		return err
	}
	loaded, err := schema.LoadSchemaFromFile(*schemaPath)
	if err != nil {
		return err
	}
	result := ingestion.IngestLines(lines, *service, loaded.Schema, store.NewEventStore())
	return printJSON(result)
}

func stdinCommand(args []string) error {
	fs := flag.NewFlagSet("stdin", flag.ContinueOnError)
	service := fs.String("service", "", "service override")
	schemaPath := fs.String("schema", "", "schema path")
	if err := fs.Parse(normalizeFlagArgs(args, map[string]bool{"service": true, "schema": true})); err != nil {
		return err
	}
	lines, err := readLines(os.Stdin)
	if err != nil {
		return err
	}
	loaded, err := schema.LoadSchemaFromFile(*schemaPath)
	if err != nil {
		return err
	}
	result := ingestion.IngestLines(lines, *service, loaded.Schema, store.NewEventStore())
	return printJSON(result)
}

func schemaCommand(args []string) error {
	if len(args) < 2 {
		return fmt.Errorf("schema command requires validate, lint, or coverage plus a path")
	}
	path := args[1]
	switch args[0] {
	case "validate":
		loaded, err := schema.LoadSchemaFromFile(path)
		if err != nil {
			return err
		}
		fmt.Println("Schema valid")
		fmt.Printf("Version: %s\n", loaded.Schema.Version)
		fmt.Printf("Events: %d\n", len(loaded.Schema.Events))
		fmt.Println("UNKNOWN: present")
		return nil
	case "lint":
		raw, err := os.ReadFile(resolveInputPath(path))
		if err != nil {
			return err
		}
		report := schemaquality.LintSchemaRaw(string(raw))
		fmt.Println("Schema lint")
		fmt.Printf("Schema: %s\n\n", path)
		fmt.Printf("Events: %d\n", report.Summary.EventCount)
		fmt.Printf("Patterns: %d\n", report.Summary.PatternCount)
		fmt.Printf("Keywords: %d\n\n", report.Summary.KeywordCount)
		for _, severity := range []string{"error", "warning", "info"} {
			fmt.Printf("%s\n", strings.ToUpper(severity))
			any := false
			for _, issue := range report.Issues {
				if issue.Severity == severity {
					any = true
					fmt.Printf("- %s", issue.Code)
					if issue.EventType != "" {
						fmt.Printf(" [%s]", issue.EventType)
					}
					fmt.Printf(": %s\n", issue.Message)
				}
			}
			if !any {
				fmt.Println("- none")
			}
			fmt.Println()
		}
		if !report.OK {
			return fmt.Errorf("schema lint found errors")
		}
		return nil
	case "coverage":
		loaded, err := schema.LoadSchemaFromFile(path)
		if err != nil {
			return err
		}
		coverage := schemaquality.CheckSchemaCoverage(loaded.Schema)
		fmt.Println("Schema coverage report")
		fmt.Printf("Schema: %s\n\n", path)
		fmt.Printf("Events: %d\n", coverage.Summary.EventCount)
		fmt.Printf("Events with positive examples: %d/%d\n", coverage.Summary.EventsWithPositiveExamples, coverage.Summary.EventCount)
		fmt.Printf("Events with negative examples: %d/%d\n", coverage.Summary.EventsWithNegativeExamples, coverage.Summary.EventCount)
		fmt.Printf("Patterns: %d\n", coverage.Summary.PatternCount)
		fmt.Printf("Keywords: %d\n\n", coverage.Summary.KeywordCount)
		fmt.Println("Example checks:")
		fmt.Printf("Passed: %d\n", coverage.Summary.Passed)
		fmt.Printf("Failed: %d\n", coverage.Summary.Failed)
		if coverage.Summary.Failed > 0 {
			return fmt.Errorf("schema coverage failed")
		}
		return nil
	default:
		return fmt.Errorf("unknown schema command %q", args[0])
	}
}

func testCommand(args []string) error {
	if len(args) == 0 {
		return fmt.Errorf("test command requires at least one fixture")
	}
	result, err := parity.RunRegressionFixtures(args)
	if err != nil {
		return err
	}
	fmt.Println("Seshat Go regression test")
	fmt.Printf("\nFixtures: %d\n", result.FixtureCount)
	fmt.Printf("Cases: %d\n", result.CaseCount)
	fmt.Printf("Passed: %d\n", result.Passed)
	fmt.Printf("Failed: %d\n", result.Failed)
	fmt.Printf("Accuracy: %.2f%%\n", result.Accuracy*100)
	fmt.Printf("UNKNOWN: %d\n", result.Unknown)
	for _, failure := range result.Failures {
		fmt.Printf("- %s expected %s got %s preview=%q\n", failure.Fixture, failure.Expected, failure.Actual, failure.SanitizedPreview)
	}
	if result.Failed > 0 {
		return fmt.Errorf("regression fixtures failed")
	}
	return nil
}

func unknownsCommand(args []string) error {
	fs := flag.NewFlagSet("unknowns", flag.ContinueOnError)
	schemaPath := fs.String("schema", "", "schema path")
	if err := fs.Parse(normalizeFlagArgs(args, map[string]bool{"schema": true})); err != nil {
		return err
	}
	if fs.NArg() < 1 {
		return fmt.Errorf("unknowns command requires a log file")
	}
	loaded, err := schema.LoadSchemaFromFile(*schemaPath)
	if err != nil {
		return err
	}
	lines, err := readLinesFromFile(fs.Arg(0))
	if err != nil {
		return err
	}
	result := schemaquality.AnalyzeUnknownLines(lines, loaded.Schema, fs.Arg(0))
	fmt.Println("UNKNOWN analysis")
	fmt.Printf("File: %s\n", result.FilePath)
	fmt.Printf("Schema: %s\n\n", *schemaPath)
	fmt.Printf("Total logs: %d\n", result.TotalLogs)
	fmt.Printf("UNKNOWN logs: %d\n", result.UnknownLogs)
	fmt.Printf("UNKNOWN ratio: %.2f%%\n\n", result.UnknownRatio*100)
	fmt.Println("Top normalized UNKNOWN patterns:")
	for i, pattern := range result.TopPatterns {
		fmt.Printf("%d. %q count=%d\n", i+1, pattern.Pattern, pattern.Count)
	}
	return nil
}

func normalizeFlagArgs(args []string, flagsWithValue map[string]bool) []string {
	flags := []string{}
	positionals := []string{}
	for index := 0; index < len(args); index++ {
		arg := args[index]
		if strings.HasPrefix(arg, "-") {
			flags = append(flags, arg)
			name := strings.TrimLeft(strings.SplitN(arg, "=", 2)[0], "-")
			if flagsWithValue[name] && !strings.Contains(arg, "=") && index+1 < len(args) {
				flags = append(flags, args[index+1])
				index++
			}
			continue
		}
		positionals = append(positionals, arg)
	}
	return append(flags, positionals...)
}

func readLinesFromFile(path string) ([]string, error) {
	file, err := os.Open(resolveInputPath(path))
	if err != nil {
		return nil, err
	}
	defer file.Close()
	return readLines(file)
}

func readLines(reader io.Reader) ([]string, error) {
	scanner := bufio.NewScanner(reader)
	lines := []string{}
	for scanner.Scan() {
		lines = append(lines, scanner.Text())
	}
	return lines, scanner.Err()
}

func printJSON(value any) error {
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetIndent("", "  ")
	return encoder.Encode(value)
}

func resolveInputPath(input string) string {
	if input == "" {
		return input
	}
	if filepath.IsAbs(input) {
		return input
	}
	if _, err := os.Stat(input); err == nil {
		return input
	}
	root, err := schema.ResolveProjectRoot()
	if err == nil {
		return filepath.Join(root, input)
	}
	return input
}
