package schemaquality

import (
	"os"
	"testing"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func TestLintMissingUnknown(t *testing.T) {
	report := LintSchemaRaw(`version: "0.1.0"
events:
  - name: TEST_EVENT
    description: Test
    severity: low
    component: test
    patterns:
      - "test event"
    keywords: []
`)
	if report.OK {
		t.Fatal("expected lint failure for missing UNKNOWN")
	}
}

func TestCoverageDefaultSchema(t *testing.T) {
	loaded, err := schema.LoadSchemaFromFile("examples/events.yaml")
	if err != nil {
		t.Fatal(err)
	}
	coverage := CheckSchemaCoverage(loaded.Schema)
	if coverage.Summary.TotalChecks == 0 {
		t.Fatal("expected coverage checks")
	}
	if coverage.Summary.Failed != 0 {
		t.Fatalf("expected no coverage failures, got %+v", coverage.Failures)
	}
}

func TestUnknownAnalysisGrouping(t *testing.T) {
	loaded, err := schema.LoadSchemaFromFile("examples/events.yaml")
	if err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(schema.ResolveInputPath("examples/logs.txt"))
	if err != nil {
		t.Fatal(err)
	}
	result := AnalyzeUnknownLines(splitTestLines(string(raw)), loaded.Schema, "examples/logs.txt")
	if result.TotalLogs == 0 || result.UnknownLogs == 0 || len(result.TopPatterns) == 0 {
		t.Fatalf("expected unknown analysis output, got %+v", result)
	}
}

func splitTestLines(input string) []string {
	lines := []string{}
	current := ""
	for _, ch := range input {
		if ch == '\n' {
			lines = append(lines, current)
			current = ""
			continue
		}
		if ch != '\r' {
			current += string(ch)
		}
	}
	if current != "" {
		lines = append(lines, current)
	}
	return lines
}
