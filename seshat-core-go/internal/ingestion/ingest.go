package ingestion

import (
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

type Summary struct {
	UnknownCount int            `json:"unknownCount"`
	UnknownRatio float64        `json:"unknownRatio"`
	ByEventType  map[string]int `json:"byEventType"`
	ByService    map[string]int `json:"byService"`
	BySeverity   map[string]int `json:"bySeverity"`
}

type Result struct {
	Processed int                 `json:"processed"`
	Skipped   int                 `json:"skipped"`
	Results   []classifier.Result `json:"results"`
	Summary   Summary             `json:"summary"`
}

func ProcessLine(line string, service string, eventSchema schema.EventSchema, eventStore *store.EventStore) (classifier.Output, bool) {
	trimmed := strings.TrimSpace(line)
	if trimmed == "" {
		return classifier.Output{}, false
	}
	output := classifier.Classify(trimmed, service, eventSchema)
	eventStore.RecordEvent(output.Result, output.RedactionCounts)
	return output, true
}

func IngestLines(lines []string, service string, eventSchema schema.EventSchema, eventStore *store.EventStore) Result {
	extraSkipped := 0
	if len(lines) > 1000 {
		extraSkipped = len(lines) - 1000
		lines = lines[:1000]
	}
	results := []classifier.Result{}
	skipped := extraSkipped
	for _, line := range lines {
		output, ok := ProcessLine(line, service, eventSchema, eventStore)
		if !ok {
			skipped++
			continue
		}
		results = append(results, output.Result)
	}
	return Result{Processed: len(results), Skipped: skipped, Results: results, Summary: Summarize(results)}
}

func Summarize(results []classifier.Result) Summary {
	summary := Summary{
		ByEventType: map[string]int{},
		ByService:   map[string]int{},
		BySeverity:  map[string]int{},
	}
	for _, result := range results {
		summary.ByEventType[result.EventType]++
		summary.ByService[result.Service]++
		summary.BySeverity[string(result.Severity)]++
		if result.EventType == "UNKNOWN" {
			summary.UnknownCount++
		}
	}
	if len(results) > 0 {
		summary.UnknownRatio = float64(summary.UnknownCount) / float64(len(results))
	}
	return summary
}
