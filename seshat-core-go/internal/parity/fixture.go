package parity

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

type Case struct {
	Input             string
	Service           string
	ExpectedEventType string
}

type Fixture struct {
	Name   string
	Schema string
	Cases  []Case
}

type Failure struct {
	Fixture          string               `json:"fixture"`
	SanitizedPreview string               `json:"sanitizedPreview"`
	Expected         string               `json:"expected"`
	Actual           string               `json:"actual"`
	Strategy         classifier.MatchedBy `json:"strategy"`
	Confidence       float64              `json:"confidence"`
}

type Result struct {
	FixtureCount int       `json:"fixtureCount"`
	CaseCount    int       `json:"caseCount"`
	Passed       int       `json:"passed"`
	Failed       int       `json:"failed"`
	Accuracy     float64   `json:"accuracy"`
	Unknown      int       `json:"unknown"`
	Failures     []Failure `json:"failures"`
}

func RunRegressionFixtures(paths []string) (Result, error) {
	result := Result{FixtureCount: len(paths), Failures: []Failure{}}
	for _, inputPath := range paths {
		fixturePath := schema.ResolveInputPath(inputPath)
		fixture, err := parseFixture(fixturePath)
		if err != nil {
			return result, err
		}
		schemaPath := resolveFixtureSchemaPath(fixturePath, fixture.Schema)
		loaded, err := schema.LoadSchemaFromFile(schemaPath)
		if err != nil {
			return result, err
		}
		for _, testCase := range fixture.Cases {
			result.CaseCount++
			output := classifier.Classify(testCase.Input, testCase.Service, loaded.Schema).Result
			if output.EventType == "UNKNOWN" {
				result.Unknown++
			}
			if output.EventType == testCase.ExpectedEventType {
				result.Passed++
			} else {
				result.Failures = append(result.Failures, Failure{
					Fixture:          fixture.Name,
					SanitizedPreview: output.OriginalLogPreview,
					Expected:         testCase.ExpectedEventType,
					Actual:           output.EventType,
					Strategy:         output.MatchedBy,
					Confidence:       output.Confidence,
				})
			}
		}
	}
	result.Failed = len(result.Failures)
	if result.CaseCount > 0 {
		result.Accuracy = float64(result.Passed) / float64(result.CaseCount)
	}
	return result, nil
}

func parseFixture(path string) (Fixture, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return Fixture{}, err
	}
	fixture := Fixture{Cases: []Case{}}
	var current *Case
	for _, line := range strings.Split(string(raw), "\n") {
		trimmed := strings.TrimSpace(strings.TrimRight(line, "\r"))
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		switch {
		case strings.HasPrefix(trimmed, "name:"):
			fixture.Name = cleanFixtureValue(valueAfterColon(trimmed))
		case strings.HasPrefix(trimmed, "schema:"):
			fixture.Schema = cleanFixtureValue(valueAfterColon(trimmed))
		case strings.HasPrefix(trimmed, "- input:"):
			fixture.Cases = append(fixture.Cases, Case{Input: cleanFixtureValue(strings.TrimSpace(strings.TrimPrefix(trimmed, "- input:")))})
			current = &fixture.Cases[len(fixture.Cases)-1]
		case current != nil && strings.HasPrefix(trimmed, "service:"):
			current.Service = cleanFixtureValue(valueAfterColon(trimmed))
		case current != nil && strings.HasPrefix(trimmed, "expectedEventType:"):
			current.ExpectedEventType = cleanFixtureValue(valueAfterColon(trimmed))
		}
	}
	return fixture, nil
}

func resolveFixtureSchemaPath(fixturePath string, schemaPath string) string {
	if filepath.IsAbs(schemaPath) {
		return schemaPath
	}
	if root, err := schema.ResolveProjectRoot(); err == nil {
		rootRelative := filepath.Join(root, schemaPath)
		if _, err := os.Stat(rootRelative); err == nil {
			return rootRelative
		}
	}
	return filepath.Join(filepath.Dir(fixturePath), schemaPath)
}

func valueAfterColon(input string) string {
	parts := strings.SplitN(input, ":", 2)
	if len(parts) < 2 {
		return ""
	}
	return strings.TrimSpace(parts[1])
}

func cleanFixtureValue(input string) string {
	value := strings.TrimSpace(input)
	var decoded string
	if strings.HasPrefix(value, "\"") && json.Unmarshal([]byte(value), &decoded) == nil {
		return decoded
	}
	if len(value) >= 2 {
		if (value[0] == '"' && value[len(value)-1] == '"') || (value[0] == '\'' && value[len(value)-1] == '\'') {
			value = value[1 : len(value)-1]
		}
	}
	return value
}
