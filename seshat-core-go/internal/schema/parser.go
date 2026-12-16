package schema

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
)

var eventNamePattern = regexp.MustCompile(`^[A-Z][A-Z0-9_]*$`)

func ParseEventSchemaFromYAML(raw string) (EventSchema, error) {
	parsed := EventSchema{}
	var current *EventDefinition
	section := ""

	for _, rawLine := range strings.Split(raw, "\n") {
		line := strings.TrimRight(rawLine, "\r")
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		if trimmed == "events:" {
			section = ""
			continue
		}
		if strings.HasPrefix(trimmed, "version:") {
			parsed.Version = cleanYAMLValue(valueAfterColon(trimmed))
			continue
		}
		if strings.HasPrefix(trimmed, "- name:") {
			event := EventDefinition{
				Name:     cleanYAMLValue(strings.TrimSpace(strings.TrimPrefix(trimmed, "- name:"))),
				Patterns: []string{},
				Keywords: []string{},
			}
			parsed.Events = append(parsed.Events, event)
			current = &parsed.Events[len(parsed.Events)-1]
			section = ""
			continue
		}
		if current == nil {
			continue
		}

		switch {
		case strings.HasPrefix(trimmed, "description:"):
			current.Description = cleanYAMLValue(valueAfterColon(trimmed))
			section = ""
		case strings.HasPrefix(trimmed, "severity:"):
			current.Severity = Severity(cleanYAMLValue(valueAfterColon(trimmed)))
			section = ""
		case strings.HasPrefix(trimmed, "component:"):
			current.Component = cleanYAMLValue(valueAfterColon(trimmed))
			section = ""
		case strings.HasPrefix(trimmed, "patterns:"):
			section = "patterns"
		case strings.HasPrefix(trimmed, "keywords:"):
			section = "keywords"
		case strings.HasPrefix(trimmed, "examples:"):
			ensureExamples(current)
			section = "examples"
		case strings.HasPrefix(trimmed, "positive:"):
			ensureExamples(current)
			section = "positive"
		case strings.HasPrefix(trimmed, "negative:"):
			ensureExamples(current)
			section = "negative"
		case strings.HasPrefix(trimmed, "- "):
			value := cleanYAMLValue(strings.TrimSpace(strings.TrimPrefix(trimmed, "- ")))
			switch section {
			case "patterns":
				current.Patterns = append(current.Patterns, value)
			case "keywords":
				current.Keywords = append(current.Keywords, value)
			case "positive":
				ensureExamples(current)
				current.Examples.Positive = append(current.Examples.Positive, value)
			case "negative":
				ensureExamples(current)
				current.Examples.Negative = append(current.Examples.Negative, value)
			}
		}
	}

	if issues := ValidateEventSchema(parsed); len(issues) > 0 {
		return parsed, errors.New(issues[0].Message)
	}
	return parsed, nil
}

func ValidateEventSchema(input EventSchema) []ValidationIssue {
	issues := []ValidationIssue{}
	if strings.TrimSpace(input.Version) == "" {
		issues = append(issues, ValidationIssue{Path: "version", Message: "Version is required"})
	}
	if len(input.Events) == 0 {
		issues = append(issues, ValidationIssue{Path: "events", Message: "events must be a non-empty array"})
	}

	seen := map[string]bool{}
	var unknown *EventDefinition
	for index := range input.Events {
		event := &input.Events[index]
		path := fmt.Sprintf("events.%d", index)
		if !eventNamePattern.MatchString(event.Name) {
			issues = append(issues, ValidationIssue{Path: path + ".name", Message: "Event name must be uppercase snake case"})
		}
		if seen[event.Name] {
			issues = append(issues, ValidationIssue{Path: path + ".name", Message: "Duplicate event name: " + event.Name})
		}
		seen[event.Name] = true
		if event.Name == "UNKNOWN" {
			unknown = event
		}
		if !validSeverity(event.Severity) {
			issues = append(issues, ValidationIssue{Path: path + ".severity", Message: "Invalid severity for " + event.Name})
		}
		if strings.TrimSpace(event.Component) == "" {
			issues = append(issues, ValidationIssue{Path: path + ".component", Message: "Component is required"})
		}
		if event.Name != "UNKNOWN" && len(event.Patterns) == 0 && len(event.Keywords) == 0 {
			issues = append(issues, ValidationIssue{Path: path, Message: event.Name + " must define at least one pattern or keyword"})
		}
	}

	if unknown == nil {
		issues = append(issues, ValidationIssue{Path: "events", Message: "UNKNOWN event must exist"})
	} else {
		if unknown.Severity != SeverityUnknown {
			issues = append(issues, ValidationIssue{Path: "events.UNKNOWN.severity", Message: "UNKNOWN must have severity unknown"})
		}
		if unknown.Component != "unknown" {
			issues = append(issues, ValidationIssue{Path: "events.UNKNOWN.component", Message: "UNKNOWN must have component unknown"})
		}
	}
	return issues
}

func GetUnknownEvent(input EventSchema) EventDefinition {
	for _, event := range input.Events {
		if event.Name == "UNKNOWN" {
			return event
		}
	}
	return EventDefinition{Name: "UNKNOWN", Description: "Log line could not be classified", Severity: SeverityUnknown, Component: "unknown"}
}

func NonUnknownEvents(input EventSchema) []EventDefinition {
	events := make([]EventDefinition, 0, len(input.Events))
	for _, event := range input.Events {
		if event.Name != "UNKNOWN" {
			events = append(events, event)
		}
	}
	return events
}

func ensureExamples(event *EventDefinition) {
	if event.Examples == nil {
		event.Examples = &Examples{Positive: []string{}, Negative: []string{}}
	}
}

func valueAfterColon(input string) string {
	parts := strings.SplitN(input, ":", 2)
	if len(parts) < 2 {
		return ""
	}
	return strings.TrimSpace(parts[1])
}

func cleanYAMLValue(input string) string {
	value := strings.TrimSpace(input)
	value = strings.TrimSuffix(value, "\r")
	if value == "[]" {
		return ""
	}
	if len(value) >= 2 {
		if (value[0] == '"' && value[len(value)-1] == '"') || (value[0] == '\'' && value[len(value)-1] == '\'') {
			value = value[1 : len(value)-1]
		}
	}
	value = strings.ReplaceAll(value, `\"`, `"`)
	return value
}

func validSeverity(severity Severity) bool {
	switch severity {
	case SeverityLow, SeverityMedium, SeverityHigh, SeverityCritical, SeverityUnknown:
		return true
	default:
		return false
	}
}
