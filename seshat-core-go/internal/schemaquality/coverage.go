package schemaquality

import (
	"fmt"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func CheckSchemaCoverage(eventSchema schema.EventSchema) CoverageResult {
	checks := []CoverageCheck{}
	for _, event := range eventSchema.Events {
		if event.Examples == nil {
			continue
		}
		for _, example := range event.Examples.Positive {
			checks = append(checks, checkExample(eventSchema, event, "positive", example))
		}
		for _, example := range event.Examples.Negative {
			checks = append(checks, checkExample(eventSchema, event, "negative", example))
		}
	}
	failures := []CoverageCheck{}
	for _, check := range checks {
		if !check.Passed {
			failures = append(failures, check)
		}
	}
	summary := summarizeSchema(eventSchema)
	return CoverageResult{
		Summary: CoverageSummary{
			Summary:     summary,
			Passed:      len(checks) - len(failures),
			Failed:      len(failures),
			TotalChecks: len(checks),
		},
		Checks:   checks,
		Failures: failures,
	}
}

func checkExample(eventSchema schema.EventSchema, event schema.EventDefinition, kind string, input string) CoverageCheck {
	output := classifier.Classify(input, "", eventSchema).Result
	expected := event.Name
	passed := output.EventType == event.Name
	if kind == "negative" {
		expected = fmt.Sprintf("not %s", event.Name)
		passed = output.EventType != event.Name
	}
	return CoverageCheck{
		EventType:        event.Name,
		Kind:             kind,
		Passed:           passed,
		Expected:         expected,
		Actual:           output.EventType,
		Strategy:         output.MatchedBy,
		Confidence:       output.Confidence,
		SanitizedPreview: output.OriginalLogPreview,
	}
}
