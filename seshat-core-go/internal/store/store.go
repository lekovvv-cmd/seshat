package store

import (
	"sort"
	"sync"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
)

type EventFilters struct {
	EventType string
	Service   string
	Severity  string
	Limit     int
}

type Stats struct {
	TotalProcessed int              `json:"totalProcessed"`
	UnknownCount   int              `json:"unknownCount"`
	UnknownRatio   float64          `json:"unknownRatio"`
	ByEventType    map[string]int   `json:"byEventType"`
	ByService      map[string]int   `json:"byService"`
	BySeverity     map[string]int   `json:"bySeverity"`
	Redactions     redaction.Counts `json:"redactions"`
	TopEventType   *string          `json:"topEventType"`
	LastIngestedAt *string          `json:"lastIngestedAt"`
}

type MetricEventCounter struct {
	EventType string `json:"event_type"`
	Severity  string `json:"severity"`
	Component string `json:"component"`
	Service   string `json:"service"`
	Count     int    `json:"count"`
}

type MetricsSnapshot struct {
	Stats             Stats
	EventCounters     []MetricEventCounter
	UnknownByService  map[string]int
	ConfidenceBuckets map[string]map[string]int
}

type EventStore struct {
	mu                sync.Mutex
	recentEvents      []classifier.Result
	totalProcessed    int
	unknownCount      int
	byEventType       map[string]int
	byService         map[string]int
	bySeverity        map[string]int
	redactions        redaction.Counts
	lastIngestedAt    *string
	eventCounters     map[string]MetricEventCounter
	unknownByService  map[string]int
	confidenceBuckets map[string]map[string]int
}

func NewEventStore() *EventStore {
	return &EventStore{
		recentEvents:      []classifier.Result{},
		byEventType:       map[string]int{},
		byService:         map[string]int{},
		bySeverity:        map[string]int{},
		eventCounters:     map[string]MetricEventCounter{},
		unknownByService:  map[string]int{},
		confidenceBuckets: map[string]map[string]int{},
	}
}

func (s *EventStore) RecordEvent(result classifier.Result, counts redaction.Counts) {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.recentEvents = append([]classifier.Result{result}, s.recentEvents...)
	if len(s.recentEvents) > 500 {
		s.recentEvents = s.recentEvents[:500]
	}
	s.totalProcessed++
	s.lastIngestedAt = &result.Timestamp
	s.byEventType[result.EventType]++
	s.byService[result.Service]++
	s.bySeverity[string(result.Severity)]++
	s.redactions = redaction.Merge(s.redactions, counts)

	key := result.EventType + "\x00" + string(result.Severity) + "\x00" + result.Component + "\x00" + result.Service
	counter := s.eventCounters[key]
	counter.EventType = result.EventType
	counter.Severity = string(result.Severity)
	counter.Component = result.Component
	counter.Service = result.Service
	counter.Count++
	s.eventCounters[key] = counter

	if result.EventType == "UNKNOWN" {
		s.unknownCount++
		s.unknownByService[result.Service]++
	}
	s.recordConfidence(result.EventType, result.Confidence)
}

func (s *EventStore) RecentEvents(filters EventFilters) []classifier.Result {
	s.mu.Lock()
	defer s.mu.Unlock()
	limit := filters.Limit
	if limit <= 0 {
		limit = 100
	}
	if limit > 500 {
		limit = 500
	}
	out := []classifier.Result{}
	for _, event := range s.recentEvents {
		if filters.EventType != "" && event.EventType != filters.EventType {
			continue
		}
		if filters.Service != "" && event.Service != filters.Service {
			continue
		}
		if filters.Severity != "" && string(event.Severity) != filters.Severity {
			continue
		}
		out = append(out, event)
		if len(out) >= limit {
			break
		}
	}
	return out
}

func (s *EventStore) Stats() Stats {
	s.mu.Lock()
	defer s.mu.Unlock()
	var top *string
	entries := make([]struct {
		Name  string
		Count int
	}, 0, len(s.byEventType))
	for name, count := range s.byEventType {
		entries = append(entries, struct {
			Name  string
			Count int
		}{name, count})
	}
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].Count == entries[j].Count {
			return entries[i].Name < entries[j].Name
		}
		return entries[i].Count > entries[j].Count
	})
	if len(entries) > 0 {
		value := entries[0].Name
		top = &value
	}
	ratio := 0.0
	if s.totalProcessed > 0 {
		ratio = float64(s.unknownCount) / float64(s.totalProcessed)
	}
	return Stats{
		TotalProcessed: s.totalProcessed,
		UnknownCount:   s.unknownCount,
		UnknownRatio:   ratio,
		ByEventType:    cloneMap(s.byEventType),
		ByService:      cloneMap(s.byService),
		BySeverity:     cloneMap(s.bySeverity),
		Redactions:     s.redactions,
		TopEventType:   top,
		LastIngestedAt: s.lastIngestedAt,
	}
}

func (s *EventStore) MetricsSnapshot() MetricsSnapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	counters := []MetricEventCounter{}
	for _, counter := range s.eventCounters {
		counters = append(counters, counter)
	}
	return MetricsSnapshot{
		Stats:             s.statsLocked(),
		EventCounters:     counters,
		UnknownByService:  cloneMap(s.unknownByService),
		ConfidenceBuckets: cloneNestedMap(s.confidenceBuckets),
	}
}

func (s *EventStore) Reset() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.recentEvents = []classifier.Result{}
	s.totalProcessed = 0
	s.unknownCount = 0
	s.byEventType = map[string]int{}
	s.byService = map[string]int{}
	s.bySeverity = map[string]int{}
	s.redactions = redaction.Counts{}
	s.lastIngestedAt = nil
	s.eventCounters = map[string]MetricEventCounter{}
	s.unknownByService = map[string]int{}
	s.confidenceBuckets = map[string]map[string]int{}
}

func (s *EventStore) recordConfidence(eventType string, confidence float64) {
	buckets := s.confidenceBuckets[eventType]
	if buckets == nil {
		buckets = map[string]int{"0.5": 0, "0.75": 0, "0.9": 0, "+Inf": 0}
	}
	if confidence <= 0.5 {
		buckets["0.5"]++
	}
	if confidence <= 0.75 {
		buckets["0.75"]++
	}
	if confidence <= 0.9 {
		buckets["0.9"]++
	}
	buckets["+Inf"]++
	s.confidenceBuckets[eventType] = buckets
}

func (s *EventStore) statsLocked() Stats {
	ratio := 0.0
	if s.totalProcessed > 0 {
		ratio = float64(s.unknownCount) / float64(s.totalProcessed)
	}
	var top *string
	maxCount := -1
	for name, count := range s.byEventType {
		if count > maxCount || (count == maxCount && top != nil && name < *top) {
			value := name
			top = &value
			maxCount = count
		}
	}
	return Stats{
		TotalProcessed: s.totalProcessed,
		UnknownCount:   s.unknownCount,
		UnknownRatio:   ratio,
		ByEventType:    cloneMap(s.byEventType),
		ByService:      cloneMap(s.byService),
		BySeverity:     cloneMap(s.bySeverity),
		Redactions:     s.redactions,
		TopEventType:   top,
		LastIngestedAt: s.lastIngestedAt,
	}
}

func cloneMap(input map[string]int) map[string]int {
	out := map[string]int{}
	for key, value := range input {
		out[key] = value
	}
	return out
}

func cloneNestedMap(input map[string]map[string]int) map[string]map[string]int {
	out := map[string]map[string]int{}
	for key, value := range input {
		out[key] = cloneMap(value)
	}
	return out
}
