package store

import (
	"strconv"
	"testing"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
)

func TestHistoryWrapAndReset(t *testing.T) {
	s := NewEventStore()
	for i := 0; i < 1200; i++ {
		event := classifier.Result{ID: strconv.Itoa(i), Service: "api", EventType: "UNKNOWN", Severity: "warn", Timestamp: strconv.Itoa(i)}
		if i%2 == 0 {
			event.EventType = "AUTH_FAILED"
		}
		s.RecordEvent(event, redaction.Counts{Email: 1})
	}
	events := s.RecentEvents(EventFilters{Limit: 1000})
	if len(events) != 500 || events[0].ID != "1199" || events[499].ID != "700" {
		t.Fatal("expected the latest 500 events in reverse insertion order")
	}
	filtered := s.RecentEvents(EventFilters{EventType: "AUTH_FAILED", Service: "api", Severity: "warn", Limit: 2})
	if len(filtered) != 2 || filtered[0].ID != "1198" || filtered[1].ID != "1196" {
		t.Fatalf("unexpected filtered history: %+v", filtered)
	}
	stats := s.Stats()
	if stats.TotalProcessed != 1200 || stats.UnknownRatio != 0.5 || stats.Redactions.Email != 1200 || *stats.TopEventType != "AUTH_FAILED" {
		t.Fatalf("unexpected cumulative stats: %+v", stats)
	}
	snapshot := s.MetricsSnapshot()
	if snapshot.UnknownByService["api"] != 600 || snapshot.ConfidenceBuckets["AUTH_FAILED"]["+Inf"] != 600 {
		t.Fatalf("unexpected cumulative metrics: %+v", snapshot)
	}
	s.Reset()
	if got := s.RecentEvents(EventFilters{}); got == nil || len(got) != 0 || s.Stats().LastIngestedAt != nil || len(s.MetricsSnapshot().EventCounters) != 0 {
		t.Fatal("reset should clear retained events and cumulative state")
	}
	s.RecordEvent(classifier.Result{ID: "fresh"}, redaction.Counts{})
	if got := s.RecentEvents(EventFilters{}); len(got) != 1 || got[0].ID != "fresh" {
		t.Fatal("stale entries after reset")
	}
}

func BenchmarkRecordEvent(b *testing.B) {
	s := NewEventStore()
	event := classifier.Result{Service: "billing", EventType: "PAYMENT_PROVIDER_TIMEOUT", Severity: "error", Component: "payments", Confidence: 0.95}
	for i := 0; i < 500; i++ {
		s.RecordEvent(event, redaction.Counts{})
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		s.RecordEvent(event, redaction.Counts{})
	}
}
