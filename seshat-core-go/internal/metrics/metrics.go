package metrics

import (
	"fmt"
	"sort"
	"strings"
	"time"

	runtimeconfig "github.com/lekovvv-cmd/seshat/seshat-core-go/internal/config"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/sources"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

type ConfigSnapshot struct {
	Loaded         bool
	Source         string
	WarningReasons []string
	LoadedAt       time.Time
}

type SecuritySnapshot struct {
	Mode              string
	AuthFailures      map[string]int
	WriteRejections   map[string]int
	RequestRejections map[string]int
}

func ConfigSnapshotFromResolved(resolved runtimeconfig.Resolved) ConfigSnapshot {
	source := "defaults"
	if resolved.Source.Loaded {
		source = "file"
	}
	reasons := make([]string, 0, len(resolved.Warnings))
	for _, warning := range resolved.Warnings {
		reasons = append(reasons, warning.Code)
	}
	return ConfigSnapshot{
		Loaded:         resolved.Source.Loaded,
		Source:         source,
		WarningReasons: reasons,
		LoadedAt:       resolved.LoadedAt,
	}
}

func Render(snapshot store.MetricsSnapshot, sourceSnapshot sources.MetricsSnapshot, configSnapshot ConfigSnapshot, securitySnapshot SecuritySnapshot, startedAt time.Time) string {
	var b strings.Builder
	b.WriteString("# HELP seshat_duration_seconds Duration from sanitized log records.\n# TYPE seshat_duration_seconds histogram\n")
	for i, le := range store.DurationBounds {
		fmt.Fprintf(&b, "seshat_duration_seconds_bucket{le=\"%g\"} %d\n", le, snapshot.Duration.Buckets[i])
	}
	count := snapshot.Duration.Buckets[len(store.DurationBounds)]
	fmt.Fprintf(&b, "seshat_duration_seconds_bucket{le=\"+Inf\"} %d\nseshat_duration_seconds_sum %g\nseshat_duration_seconds_count %d\n", count, snapshot.Duration.Sum, count)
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
	renderConfigMetrics(&b, configSnapshot)
	renderSecurityMetrics(&b, securitySnapshot)
	renderSourceMetrics(&b, sourceSnapshot)
	return b.String()
}

func renderConfigMetrics(b *strings.Builder, snapshot ConfigSnapshot) {
	loadedValue := 0
	if snapshot.Loaded {
		loadedValue = 1
	}
	b.WriteString("# HELP seshat_config_loaded Runtime config file loaded state by bounded source.\n")
	b.WriteString("# TYPE seshat_config_loaded gauge\n")
	fmt.Fprintf(b, "seshat_config_loaded{source=%q} %d\n", snapshot.Source, loadedValue)
	b.WriteString("# HELP seshat_config_warnings_total Runtime config warning count by bounded reason.\n")
	b.WriteString("# TYPE seshat_config_warnings_total gauge\n")
	warnings := map[string]int{}
	for _, reason := range snapshot.WarningReasons {
		warnings[reason]++
	}
	for _, reason := range sortedKeys(warnings) {
		fmt.Fprintf(b, "seshat_config_warnings_total{reason=%q} %d\n", reason, warnings[reason])
	}
	b.WriteString("# HELP seshat_config_last_reload_timestamp_seconds Unix timestamp for the last resolved runtime config load.\n")
	b.WriteString("# TYPE seshat_config_last_reload_timestamp_seconds gauge\n")
	if snapshot.LoadedAt.IsZero() {
		fmt.Fprintf(b, "seshat_config_last_reload_timestamp_seconds 0\n")
	} else {
		fmt.Fprintf(b, "seshat_config_last_reload_timestamp_seconds %.0f\n", float64(snapshot.LoadedAt.Unix()))
	}
}

func renderSecurityMetrics(b *strings.Builder, snapshot SecuritySnapshot) {
	mode := snapshot.Mode
	if mode == "" {
		mode = "local_dev"
	}
	b.WriteString("# HELP seshat_security_mode Current bounded security mode.\n")
	b.WriteString("# TYPE seshat_security_mode gauge\n")
	for _, candidate := range []string{"local_dev", "read_only", "admin"} {
		value := 0
		if candidate == mode {
			value = 1
		}
		fmt.Fprintf(b, "seshat_security_mode{mode=%q} %d\n", candidate, value)
	}
	b.WriteString("# HELP seshat_security_auth_failures_total Authentication failures by bounded reason.\n")
	b.WriteString("# TYPE seshat_security_auth_failures_total counter\n")
	for _, reason := range sortedKeys(snapshot.AuthFailures) {
		fmt.Fprintf(b, "seshat_security_auth_failures_total{reason=%q} %d\n", reason, snapshot.AuthFailures[reason])
	}
	b.WriteString("# HELP seshat_security_write_rejections_total Runtime write rejections by bounded reason.\n")
	b.WriteString("# TYPE seshat_security_write_rejections_total counter\n")
	for _, reason := range sortedKeys(snapshot.WriteRejections) {
		fmt.Fprintf(b, "seshat_security_write_rejections_total{reason=%q} %d\n", reason, snapshot.WriteRejections[reason])
	}
	b.WriteString("# HELP seshat_request_rejections_total Request rejections by bounded reason.\n")
	b.WriteString("# TYPE seshat_request_rejections_total counter\n")
	for _, reason := range sortedKeys(snapshot.RequestRejections) {
		fmt.Fprintf(b, "seshat_request_rejections_total{reason=%q} %d\n", reason, snapshot.RequestRejections[reason])
	}
}

func renderSourceMetrics(b *strings.Builder, snapshot sources.MetricsSnapshot) {
	b.WriteString("# HELP seshat_sources_total Source registry sources by type and status.\n")
	b.WriteString("# TYPE seshat_sources_total gauge\n")
	for _, counter := range snapshot.SourcesByStatus {
		fmt.Fprintf(b, "seshat_sources_total{source_type=%q,status=%q} %d\n", counter.SourceType, counter.Status, counter.Count)
	}
	b.WriteString("# HELP seshat_source_lines_read_total Complete lines read by managed sources.\n")
	b.WriteString("# TYPE seshat_source_lines_read_total counter\n")
	for _, counter := range snapshot.LinesRead {
		fmt.Fprintf(b, "seshat_source_lines_read_total{source_type=%q,service=%q} %d\n", counter.SourceType, counter.Service, counter.Count)
	}
	b.WriteString("# HELP seshat_source_lines_processed_total Lines processed by managed sources.\n")
	b.WriteString("# TYPE seshat_source_lines_processed_total counter\n")
	for _, counter := range snapshot.LinesProcessed {
		fmt.Fprintf(b, "seshat_source_lines_processed_total{source_type=%q,service=%q} %d\n", counter.SourceType, counter.Service, counter.Count)
	}
	b.WriteString("# HELP seshat_source_lines_dropped_total Lines dropped by managed sources by bounded reason.\n")
	b.WriteString("# TYPE seshat_source_lines_dropped_total counter\n")
	for _, counter := range snapshot.LinesDropped {
		fmt.Fprintf(b, "seshat_source_lines_dropped_total{source_type=%q,reason=%q} %d\n", counter.SourceType, counter.Reason, counter.Count)
	}
	b.WriteString("# HELP seshat_source_errors_total Source errors by bounded reason.\n")
	b.WriteString("# TYPE seshat_source_errors_total counter\n")
	for _, counter := range snapshot.Errors {
		fmt.Fprintf(b, "seshat_source_errors_total{source_type=%q,reason=%q} %d\n", counter.SourceType, counter.Reason, counter.Count)
	}
	b.WriteString("# HELP seshat_source_last_seen_timestamp_seconds Unix timestamp for the last line observed by source type and service.\n")
	b.WriteString("# TYPE seshat_source_last_seen_timestamp_seconds gauge\n")
	for _, item := range snapshot.LastSeen {
		fmt.Fprintf(b, "seshat_source_last_seen_timestamp_seconds{source_type=%q,service=%q} %.0f\n", item.SourceType, item.Service, item.Timestamp)
	}
	b.WriteString("# HELP seshat_source_running Running source count by source type and service.\n")
	b.WriteString("# TYPE seshat_source_running gauge\n")
	for _, counter := range snapshot.Running {
		fmt.Fprintf(b, "seshat_source_running{source_type=%q,service=%q} %d\n", counter.SourceType, counter.Service, counter.Count)
	}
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
