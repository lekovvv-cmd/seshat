package schemaquality

import (
	"regexp"
	"sort"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

type Groups map[[2]string]UnknownPattern

func (g Groups) Add(event classifier.Result) {
	if event.EventType != "UNKNOWN" {
		return
	}
	pattern := normalizeUnknownPattern(event.SanitizedLog)
	key := [2]string{event.Service, pattern}
	row := g[key]
	if row.Count == 0 {
		row = UnknownPattern{Pattern: pattern, Service: event.Service, Example: event.SanitizedLog}
	}
	row.Count++
	g[key] = row
}

func (g Groups) Sorted() []UnknownPattern {
	rows := make([]UnknownPattern, 0, len(g))
	for _, row := range g {
		rows = append(rows, row)
	}
	sort.Slice(rows, func(i, j int) bool {
		a, b := rows[i], rows[j]
		if a.Count != b.Count {
			return a.Count > b.Count
		}
		if a.Service != b.Service {
			return a.Service < b.Service
		}
		return a.Pattern < b.Pattern
	})
	return rows
}

func AnalyzeUnknownLines(lines []string, eventSchema schema.EventSchema, filePath string) UnknownAnalysisResult {
	groups := Groups{}
	result := UnknownAnalysisResult{FilePath: filePath}
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		result.TotalLogs++
		event := classifier.Classify(trimmed, "", eventSchema).Result
		if event.EventType == "UNKNOWN" {
			result.UnknownLogs++
			groups.Add(event)
		}
	}
	if result.TotalLogs > 0 {
		result.UnknownRatio = float64(result.UnknownLogs) / float64(result.TotalLogs)
	}
	patterns := groups.Sorted()
	result.TopPatterns = patterns[:min(10, len(patterns))]
	return result
}

func normalizeUnknownPattern(input string) string {
	value := servicePrefixRegexp.ReplaceAllString(strings.TrimSpace(input), "")
	value = levelRegexp.ReplaceAllString(value, "")
	value = durationRegexp.ReplaceAllString(value, "[duration]")
	value = numberRegexp.ReplaceAllString(value, "[number]")
	if normalized := classifier.Normalize(value); normalized != "" {
		return normalized
	}
	return "unknown pattern"
}

var servicePrefixRegexp = regexp.MustCompile(`^\[[a-zA-Z0-9_-]{1,64}\]\s*`)
var levelRegexp = regexp.MustCompile(`(?i)^(?:TRACE|DEBUG|INFO|WARN(?:ING)?|ERROR|FATAL|CRITICAL)(?:\s+|$)`)
var durationRegexp = regexp.MustCompile(`(?i)\b\d+ms\b`)
var numberRegexp = regexp.MustCompile(`\b\d+\b`)
