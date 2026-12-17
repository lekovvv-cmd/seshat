package store

import (
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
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

func TestSchemaChurnBudget(t *testing.T) {
	s := NewEventStore()
	for i := range 10000 {
		name := "kind" + strconv.Itoa(i)
		s.RecordEvent(classifier.Result{EventType: name, Component: name, Service: name}, redaction.Counts{})
	}
	m := s.MetricsSnapshot()
	total := 0
	for _, c := range m.EventCounters {
		total += c.Count
	}
	if total != 10000 || len(m.EventCounters) != 129 || len(m.ConfidenceBuckets) != 129 || len(m.Stats.ByService) != 129 {
		t.Fatal("counter budget or reconciliation failed")
	}
	s.Reset()
	s.RecordEvent(classifier.Result{EventType: "new"}, redaction.Counts{})
	if s.Stats().ByEventType[overflow] != 1 {
		t.Fatal("reset released series budget")
	}
}

func TestSnapshotPositions(t *testing.T) {
	s := NewEventStoreWithRetention(1000)
	add := func(i int) {
		kind, severity, service := "UNKNOWN", "unknown", "api"
		if i < 100 || i == 599 {
			kind, severity, service = "TIMEOUT", "high", "billing"
		}
		line := "routine"
		if i == 0 {
			line = "qa-matching-sentinel"
		}
		s.RecordEvent(classifier.Result{ID: strconv.Itoa(i), Service: service, EventType: kind, Severity: schema.Severity(severity), SanitizedLog: line, Timestamp: "2026-01-01T00:00:00Z"}, redaction.Counts{})
	}
	for i := range 600 {
		add(i)
	}
	q := Query{EventFilters: EventFilters{Limit: 999}}
	p, err := s.Query(q)
	if err != nil || p.Matching != 600 || p.Retained != 600 || len(p.Events) != 500 || p.Next == "" || p.Summary.BySeverity["high"] != 101 || p.Summary.Unknown != 499 || p.Summary.Bins[0].Total != 600 {
		t.Fatal(err, p.Matching, p.Next)
	}
	q.Snapshot = p.Snapshot
	done := make(chan struct{})
	go func() {
		defer close(done)
		for i := 600; i < 1000; i++ {
			add(i)
		}
	}()
	q.Offset = 500
	second, err := s.Query(q)
	if err != nil || len(second.Events) != 100 || second.Next != "" {
		t.Fatal(err, len(second.Events))
	}
	for i, e := range append(p.Events, second.Events...) {
		if e.ID != strconv.Itoa(599-i) {
			t.Fatal(i, e.ID)
		}
	}
	<-done
	q.Offset = 0
	q.Service = "billing"
	q.Severity = "high"
	q.Text = "SENTINEL"
	filtered, err := s.Query(q)
	if err != nil || filtered.Matching != 1 {
		t.Fatal(err, filtered.Matching)
	}
	q.Recent = true
	recent, err := s.Query(q)
	if err != nil || recent.Matching != 0 || recent.Searched != 500 {
		t.Fatal(err, recent.Matching)
	}
	q.Recent = false
	add(1000)
	if _, err := s.Query(q); err != ErrExpired {
		t.Fatal("overwritten snapshot")
	}
	current, _ := s.Query(Query{})
	if current.Evicted != 1 || current.Retained != 1000 {
		t.Fatal(current.Evicted)
	}
	s.Reset()
	if _, err := s.Query(Query{Snapshot: current.Snapshot}); err != ErrExpired {
		t.Fatal("reset reused snapshot")
	}
}
