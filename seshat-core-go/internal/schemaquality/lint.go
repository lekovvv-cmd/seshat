package schemaquality

import (
	"fmt"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

var broadPatterns = map[string]bool{"error": true, "failed": true, "timeout": true, "exception": true, "warning": true, "warn": true, "unauthorized": true, "denied": true}
var genericKeywords = map[string]bool{"error": true, "failed": true, "fail": true, "warning": true, "warn": true, "info": true, "debug": true, "request": true, "response": true, "service": true}

func LintSchemaRaw(raw string) LintResult {
	eventSchema, err := schema.ParseEventSchemaFromYAML(raw)
	if err != nil {
		return LintResult{
			OK: false,
			Issues: []Issue{{
				Severity: "error",
				Code:     "SCHEMA_VALIDATION_ERROR",
				Message:  err.Error(),
			}},
			Summary: Summary{},
		}
	}
	issues := []Issue{}
	for _, validation := range schema.ValidateEventSchema(eventSchema) {
		issues = append(issues, Issue{Severity: "error", Code: "SCHEMA_VALIDATION_ERROR", Message: validation.Message, Path: validation.Path})
	}
	summary := summarizeSchema(eventSchema)
	patternOwners := map[string]string{}
	for index, event := range eventSchema.Events {
		localPatterns := map[string]bool{}
		for _, pattern := range event.Patterns {
			normalized := strings.ToLower(strings.TrimSpace(pattern))
			path := fmt.Sprintf("events.%d.patterns", index)
			if localPatterns[normalized] {
				issues = append(issues, Issue{Severity: "error", Code: "DUPLICATE_PATTERN_IN_EVENT", Message: "Duplicate pattern in " + event.Name + ": " + pattern, EventType: event.Name, Path: path})
			}
			localPatterns[normalized] = true
			if owner, ok := patternOwners[normalized]; ok && owner != event.Name {
				issues = append(issues, Issue{Severity: "error", Code: "DUPLICATE_PATTERN_ACROSS_EVENTS", Message: fmt.Sprintf("Pattern %q is shared by %s and %s", pattern, owner, event.Name), EventType: event.Name, Path: path})
			}
			patternOwners[normalized] = event.Name
			if broadPatterns[normalized] {
				issues = append(issues, Issue{Severity: "warning", Code: "BROAD_PATTERN", Message: fmt.Sprintf("Pattern %q is broad and may overmatch", pattern), EventType: event.Name, Path: path})
			}
		}
		genericCount := 0
		for _, keyword := range event.Keywords {
			normalized := strings.ToLower(strings.TrimSpace(keyword))
			if genericKeywords[normalized] {
				genericCount++
				issues = append(issues, Issue{Severity: "warning", Code: "GENERIC_KEYWORD", Message: fmt.Sprintf("Keyword %q is generic and may reduce precision", keyword), EventType: event.Name, Path: fmt.Sprintf("events.%d.keywords", index)})
			}
		}
		positive, negative := exampleCounts(event)
		if event.Name != "UNKNOWN" && positive == 0 {
			issues = append(issues, Issue{Severity: "warning", Code: "MISSING_POSITIVE_EXAMPLES", Message: event.Name + " has no positive examples", EventType: event.Name})
		}
		if event.Name != "UNKNOWN" && negative == 0 {
			issues = append(issues, Issue{Severity: "warning", Code: "MISSING_NEGATIVE_EXAMPLES", Message: event.Name + " has no negative examples", EventType: event.Name})
		}
		if genericCount >= 3 {
			issues = append(issues, Issue{Severity: "warning", Code: "TOO_MANY_GENERIC_KEYWORDS", Message: fmt.Sprintf("%s has %d generic keywords", event.Name, genericCount), EventType: event.Name})
		}
		if event.Name != "UNKNOWN" && len(event.Patterns)+len(event.Keywords) == 1 {
			issues = append(issues, Issue{Severity: "warning", Code: "ONLY_ONE_WEAK_SIGNAL", Message: event.Name + " has only one classification signal", EventType: event.Name})
		}
		if event.Name == "UNKNOWN" && (len(event.Patterns) > 0 || len(event.Keywords) > 0) {
			issues = append(issues, Issue{Severity: "warning", Code: "UNKNOWN_HAS_RULES", Message: "UNKNOWN should remain a fallback-only event", EventType: event.Name})
		}
	}
	issues = append(issues, Issue{Severity: "info", Code: "SCHEMA_COUNTS", Message: fmt.Sprintf("Events: %d, patterns: %d, keywords: %d", summary.EventCount, summary.PatternCount, summary.KeywordCount)})
	issues = append(issues, Issue{Severity: "info", Code: "EXAMPLE_COUNTS", Message: fmt.Sprintf("Events with positive examples: %d/%d; negative examples: %d/%d", summary.EventsWithPositiveExamples, summary.EventCount, summary.EventsWithNegativeExamples, summary.EventCount)})
	return LintResult{OK: !hasError(issues), Issues: issues, Summary: summary}
}

func hasError(issues []Issue) bool {
	for _, issue := range issues {
		if issue.Severity == "error" {
			return true
		}
	}
	return false
}

func summarizeSchema(eventSchema schema.EventSchema) Summary {
	summary := Summary{EventCount: len(eventSchema.Events)}
	for _, event := range eventSchema.Events {
		summary.PatternCount += len(event.Patterns)
		summary.KeywordCount += len(event.Keywords)
		positive, negative := exampleCounts(event)
		if positive > 0 {
			summary.EventsWithPositiveExamples++
		}
		if negative > 0 {
			summary.EventsWithNegativeExamples++
		}
	}
	return summary
}

func exampleCounts(event schema.EventDefinition) (int, int) {
	if event.Examples == nil {
		return 0, 0
	}
	return len(event.Examples.Positive), len(event.Examples.Negative)
}
