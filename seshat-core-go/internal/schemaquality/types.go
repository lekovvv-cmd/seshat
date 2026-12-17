package schemaquality

import "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"

type Issue struct {
	Severity  string `json:"severity"`
	Code      string `json:"code"`
	Message   string `json:"message"`
	EventType string `json:"eventType,omitempty"`
	Path      string `json:"path,omitempty"`
}

type Summary struct {
	EventCount                 int `json:"eventCount"`
	PatternCount               int `json:"patternCount"`
	KeywordCount               int `json:"keywordCount"`
	EventsWithPositiveExamples int `json:"eventsWithPositiveExamples"`
	EventsWithNegativeExamples int `json:"eventsWithNegativeExamples"`
}

type LintResult struct {
	OK      bool    `json:"ok"`
	Issues  []Issue `json:"issues"`
	Summary Summary `json:"summary"`
}

type CoverageCheck struct {
	EventType        string               `json:"eventType"`
	Kind             string               `json:"kind"`
	Passed           bool                 `json:"passed"`
	Expected         string               `json:"expected"`
	Actual           string               `json:"actual"`
	Strategy         classifier.MatchedBy `json:"strategy"`
	Confidence       float64              `json:"confidence"`
	SanitizedPreview string               `json:"sanitizedPreview"`
}

type CoverageSummary struct {
	Summary
	Passed      int `json:"passed"`
	Failed      int `json:"failed"`
	TotalChecks int `json:"totalChecks"`
}

type CoverageResult struct {
	Summary  CoverageSummary `json:"summary"`
	Checks   []CoverageCheck `json:"checks"`
	Failures []CoverageCheck `json:"failures"`
}

type QualityReport struct {
	ValidationStatus string          `json:"validationStatus"`
	Lint             LintResult      `json:"lint"`
	Coverage         *CoverageResult `json:"coverage"`
}

type UnknownPattern struct {
	Service string `json:"service"`
	Example string `json:"example"`
	Pattern string `json:"pattern"`
	Count   int    `json:"count"`
}

type UnknownAnalysisResult struct {
	FilePath     string           `json:"filePath"`
	TotalLogs    int              `json:"totalLogs"`
	UnknownLogs  int              `json:"unknownLogs"`
	UnknownRatio float64          `json:"unknownRatio"`
	TopPatterns  []UnknownPattern `json:"topPatterns"`
}
