package schemaquality

import (
	"regexp"
	"sort"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func AnalyzeUnknownLines(lines []string, eventSchema schema.EventSchema, filePath string) UnknownAnalysisResult {
	groups := map[string]int{}
	total := 0
	unknown := 0
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		total++
		result := classifier.Classify(trimmed, "", eventSchema).Result
		if result.EventType != "UNKNOWN" {
			continue
		}
		unknown++
		groups[normalizeUnknownPattern(result.SanitizedLog)]++
	}
	patterns := []UnknownPattern{}
	for pattern, count := range groups {
		patterns = append(patterns, UnknownPattern{Pattern: pattern, Count: count})
	}
	sort.Slice(patterns, func(i, j int) bool {
		if patterns[i].Count == patterns[j].Count {
			return patterns[i].Pattern < patterns[j].Pattern
		}
		return patterns[i].Count > patterns[j].Count
	})
	if len(patterns) > 10 {
		patterns = patterns[:10]
	}
	ratio := 0.0
	if total > 0 {
		ratio = float64(unknown) / float64(total)
	}
	return UnknownAnalysisResult{FilePath: filePath, TotalLogs: total, UnknownLogs: unknown, UnknownRatio: ratio, TopPatterns: patterns}
}

func normalizeUnknownPattern(input string) string {
	value := servicePrefixRegexp.ReplaceAllString(input, "")
	value = durationRegexp.ReplaceAllString(value, "[duration]")
	value = numberRegexp.ReplaceAllString(value, "[number]")
	return classifier.Normalize(value)
}

var servicePrefixRegexp = regexp.MustCompile(`^\[[^\]]+\]\s*`)
var durationRegexp = regexp.MustCompile(`(?i)\b\d+ms\b`)
var numberRegexp = regexp.MustCompile(`\b\d+\b`)
