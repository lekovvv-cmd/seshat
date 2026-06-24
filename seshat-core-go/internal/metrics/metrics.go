package metrics

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

func Render(snapshot store.MetricsSnapshot, startedAt time.Time) string {
	var b strings.Builder
	b.WriteString("# HELP seshat_processed_logs_total Total processed log lines by service.\n")
	b.WriteString("# TYPE seshat_processed_logs_total counter\n")
	for _, key := range sortedKeys(snapshot.Stats.ByService) {
		fmt.Fprintf(&b, "seshat_processed_logs_total{service=%q} %d\n", key, snapshot.Stats.ByService[key])
	}
	b.WriteString("# HELP seshat_log_events_total Classified semantic log events.\n")
	b.WriteString("# TYPE seshat_log_events_total counter\n")
	sort.Slice(snapshot.EventCounters, func(i, j int) bool {
		return snapshot.EventCounters[i].EventType < snapshot.EventCounters[j].EventType
	})
	for _, counter := range snapshot.EventCounters {
		fmt.Fprintf(&b, "seshat_log_events_total{event_type=%q,severity=%q,component=%q,service=%q} %d\n", counter.EventType, counter.Severity, counter.Component, counter.Service, counter.Count)
	}
	b.WriteString("# HELP seshat_unknown_events_total Log lines classified as UNKNOWN by service.\n")
	b.WriteString("# TYPE seshat_unknown_events_total counter\n")
	for _, key := range sortedKeys(snapshot.UnknownByService) {
		fmt.Fprintf(&b, "seshat_unknown_events_total{service=%q} %d\n", key, snapshot.UnknownByService[key])
	}
	b.WriteString("# HELP seshat_redacted_fields_total Redacted fields by field type.\n")
	b.WriteString("# TYPE seshat_redacted_fields_total counter\n")
	redactions := map[string]int{
		"email":  snapshot.Stats.Redactions.Email,
		"token":  snapshot.Stats.Redactions.Token,
		"uuid":   snapshot.Stats.Redactions.UUID,
		"id":     snapshot.Stats.Redactions.ID,
		"ip":     snapshot.Stats.Redactions.IP,
		"secret": snapshot.Stats.Redactions.Secret,
	}
	for _, key := range sortedKeys(redactions) {
		fmt.Fprintf(&b, "seshat_redacted_fields_total{field_type=%q} %d\n", key, redactions[key])
	}
	b.WriteString("# HELP seshat_classifier_confidence_bucket Cumulative classifier confidence buckets by event type.\n")
	b.WriteString("# TYPE seshat_classifier_confidence_bucket gauge\n")
	for _, eventType := range sortedNestedKeys(snapshot.ConfidenceBuckets) {
		for _, le := range []string{"0.5", "0.75", "0.9", "+Inf"} {
			fmt.Fprintf(&b, "seshat_classifier_confidence_bucket{event_type=%q,le=%q} %d\n", eventType, le, snapshot.ConfidenceBuckets[eventType][le])
		}
	}
	b.WriteString("# HELP seshat_go_runtime_info Go runtime info.\n")
	b.WriteString("# TYPE seshat_go_runtime_info gauge\n")
	b.WriteString("seshat_go_runtime_info 1\n")
	b.WriteString("# HELP seshat_go_uptime_seconds Go runtime uptime in seconds.\n")
	b.WriteString("# TYPE seshat_go_uptime_seconds gauge\n")
	fmt.Fprintf(&b, "seshat_go_uptime_seconds %.0f\n", time.Since(startedAt).Seconds())
	return b.String()
}

func sortedKeys(input map[string]int) []string {
	keys := make([]string, 0, len(input))
	for key := range input {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}

func sortedNestedKeys(input map[string]map[string]int) []string {
	keys := make([]string, 0, len(input))
	for key := range input {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}
