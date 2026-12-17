package store

import (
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
	Duration          DurationHistogram
	Stats             Stats
	EventCounters     []MetricEventCounter
	UnknownByService  map[string]int
	ConfidenceBuckets map[string]map[string]int
}

// Admission lasts until restart, including across resets and schema changes.
const SeriesBudget = 128
const overflow = "__overflow__"

func admit[K comparable](seen map[K]struct{}, key, fallback K) K {
	if _, ok := seen[key]; ok {
		return key
	}
	if len(seen) >= SeriesBudget {
		return fallback
	}
	seen[key] = struct{}{}
	return key
}

type EventStore struct {
	duration                    DurationHistogram
	epoch                       string
	services, types, severities map[string]struct{}
	tuples                      map[eventKey]struct{}
	mu                          sync.RWMutex
	recentEvents                []classifier.Result
	retention                   int
	next                        int
	totalProcessed              int
	unknownCount                int
	byEventType                 map[string]int
	byService                   map[string]int
	bySeverity                  map[string]int
	redactions                  redaction.Counts
	lastIngestedAt              string
	eventCounters               map[eventKey]int
	unknownByService            map[string]int
	confidenceBuckets           map[string]map[string]int
}

type eventKey struct {
	eventType, severity, component, service string
}

const defaultRetention = 500

func NewEventStore() *EventStore {
	return NewEventStoreWithRetention(defaultRetention)
}

func NewEventStoreWithRetention(retention int) *EventStore {
	if retention <= 0 {
		retention = defaultRetention
	}
	return &EventStore{
		epoch: generation(), retention: retention,
		services: map[string]struct{}{}, types: map[string]struct{}{}, severities: map[string]struct{}{}, tuples: map[eventKey]struct{}{},
		byEventType:       map[string]int{},
		byService:         map[string]int{},
		bySeverity:        map[string]int{},
		eventCounters:     map[eventKey]int{},
		unknownByService:  map[string]int{},
		confidenceBuckets: map[string]map[string]int{},
	}
}

func (s *EventStore) RecordEvent(result classifier.Result, counts redaction.Counts) {
	s.mu.Lock()
	defer s.mu.Unlock()

	// Grow on demand, then overwrite the oldest slot without moving the history.
	if len(s.recentEvents) < s.retention {
		s.recentEvents = append(s.recentEvents, result)
	} else {
		s.recentEvents[s.next] = result
	}
	s.next = (s.next + 1) % s.retention
	s.totalProcessed++
	s.lastIngestedAt = result.Timestamp
	service := admit(s.services, result.Service, overflow)
	kind := admit(s.types, result.EventType, overflow)
	severity := admit(s.severities, string(result.Severity), overflow)
	s.byEventType[kind]++
	s.byService[service]++
	s.bySeverity[severity]++
	s.redactions = redaction.Merge(s.redactions, counts)

	key := eventKey{result.EventType, string(result.Severity), result.Component, result.Service}
	s.eventCounters[admit(s.tuples, key, eventKey{overflow, overflow, overflow, overflow})]++

	if result.EventType == "UNKNOWN" {
		s.unknownCount++
		s.unknownByService[service]++
	}
	if result.DurationMS != nil {
		s.duration.Observe(*result.DurationMS)
	}
	s.recordConfidence(kind, result.Confidence)
}

func (s *EventStore) RecentEvents(filters EventFilters) []classifier.Result {
	s.mu.RLock()
	defer s.mu.RUnlock()
	limit := filters.Limit
	if limit <= 0 {
		limit = 100
	}
	if limit > 500 {
		limit = 500
	}
	out := make([]classifier.Result, 0, min(limit, len(s.recentEvents)))
	index := s.next
	for range s.recentEvents {
		if index == 0 {
			index = len(s.recentEvents)
		}
		index--
		event := s.recentEvents[index]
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
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.statsLocked()
}

func (s *EventStore) MetricsSnapshot() MetricsSnapshot {
	s.mu.RLock()
	defer s.mu.RUnlock()
	counters := make([]MetricEventCounter, 0, len(s.eventCounters))
	for key, count := range s.eventCounters {
		counters = append(counters, MetricEventCounter{
			EventType: key.eventType, Severity: key.severity, Component: key.component, Service: key.service, Count: count,
		})
	}
	return MetricsSnapshot{Duration: s.duration,
		Stats:             s.statsLocked(),
		EventCounters:     counters,
		UnknownByService:  cloneMap(s.unknownByService),
		ConfidenceBuckets: cloneNestedMap(s.confidenceBuckets),
	}
}

func (s *EventStore) Reset() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.duration = DurationHistogram{}
	s.epoch = generation()
	s.recentEvents = nil
	s.next = 0
	s.totalProcessed = 0
	s.unknownCount = 0
	s.byEventType = map[string]int{}
	s.byService = map[string]int{}
	s.bySeverity = map[string]int{}
	s.redactions = redaction.Counts{}
	s.lastIngestedAt = ""
	s.eventCounters = map[eventKey]int{}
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
	var last *string
	if s.totalProcessed > 0 {
		ratio = float64(s.unknownCount) / float64(s.totalProcessed)
		value := s.lastIngestedAt
		last = &value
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
		LastIngestedAt: last,
	}
}

func cloneMap(input map[string]int) map[string]int {
	out := make(map[string]int, len(input))
	for key, value := range input {
		out[key] = value
	}
	return out
}

func cloneNestedMap(input map[string]map[string]int) map[string]map[string]int {
	out := make(map[string]map[string]int, len(input))
	for key, value := range input {
		out[key] = cloneMap(value)
	}
	return out
}
