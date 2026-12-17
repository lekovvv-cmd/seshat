package runtimeconfig

import (
	"fmt"
	"os"
	"strings"
)

func PrintResolved(resolved Resolved) (string, error) {
	cfg := resolved.Config
	var b strings.Builder

	fmt.Fprintf(&b, "version: %q\n\n", cfg.Version)
	fmt.Fprintf(&b, "server:\n  listen: %q\n  ui_enabled: %t\n  cors:\n    enabled: %t\n    allowed_origins:\n", cfg.Server.Listen, cfg.Server.UIEnabled, cfg.Server.CORS.Enabled)
	writeStringList(&b, 6, cfg.Server.CORS.AllowedOrigins)

	fmt.Fprintf(&b, "\nschema:\n  path: %q\n  reload:\n    enabled: %t\n    validate_before_apply: %t\n", cfg.Schema.Path, cfg.Schema.Reload.Enabled, cfg.Schema.Reload.ValidateBeforeApply)

	b.WriteString("\nsources:\n")
	for _, source := range cfg.Sources {
		fmt.Fprintf(&b, "  - name: %q\n    type: %q\n    service: %q\n    enabled: %t\n    config:\n      path: %q\n      start_at: %q\n      poll_interval_ms: %d\n", source.Name, source.Type, source.Service, source.Enabled, source.Config.Path, source.Config.StartAt, source.Config.PollIntervalMS)
	}

	fmt.Fprintf(&b, "\nredaction:\n  enabled: %t\n  fail_on_leak: %t\n  fields:\n", cfg.Redaction.Enabled, cfg.Redaction.FailOnLeak)
	writeStringList(&b, 4, cfg.Redaction.Fields)

	fmt.Fprintf(&b, "\nmetrics:\n  enabled: %t\n  path: %q\n  prefix: %q\n  allowed_labels:\n", cfg.Metrics.Enabled, cfg.Metrics.Path, cfg.Metrics.Prefix)
	writeStringList(&b, 4, cfg.Metrics.AllowedLabels)
	b.WriteString("  forbidden_labels:\n")
	writeStringList(&b, 4, cfg.Metrics.ForbiddenLabels)

	fmt.Fprintf(&b, "\nstorage:\n  mode: %q\n  checkpoint_path: %q\n  retention:\n    semantic_events: %d\n", cfg.Storage.Mode, cfg.Storage.CheckpointPath, cfg.Storage.Retention.SemanticEvents)
	fmt.Fprintf(&b, "\nsecurity:\n  disable_demo: %t\n  file_roots:\n", cfg.Security.DisableDemo)
	writeStringList(&b, 4, cfg.Security.FileRoots)
	fmt.Fprintf(&b, "  ingest_token:\n    enabled: %t\n    env: %q\n    resolved: %q\n  ui:\n    mode: %q\n", cfg.Security.IngestToken.Enabled, cfg.Security.IngestToken.Env, secretState(cfg.Security.IngestToken.Env), cfg.Security.UI.Mode)
	fmt.Fprintf(&b, "\nlimits:\n  max_line_bytes: %d\n  max_batch_lines: %d\n  max_request_bytes: %d\n  source_poll_interval_min_ms: %d\n  source_poll_interval_max_ms: %d\n", cfg.Limits.MaxLineBytes, cfg.Limits.MaxBatchLines, cfg.Limits.MaxRequestBytes, cfg.Limits.SourcePollIntervalMinMS, cfg.Limits.SourcePollIntervalMaxMS)
	fmt.Fprintf(&b, "\nintegrations:\n  prometheus:\n    enabled: %t\n  grafana:\n    enabled: %t\n    url: %q\n  lab:\n    enabled: %t\n    url: %q\n", cfg.Integrations.Prometheus.Enabled, cfg.Integrations.Grafana.Enabled, cfg.Integrations.Grafana.URL, cfg.Integrations.Lab.Enabled, cfg.Integrations.Lab.URL)
	return b.String(), nil
}

func secretState(envName string) string {
	if envName == "" {
		return "[unset]"
	}
	if os.Getenv(envName) == "" {
		return "[unset]"
	}
	return "[set]"
}

func writeStringList(b *strings.Builder, indent int, values []string) {
	prefix := strings.Repeat(" ", indent)
	if len(values) == 0 {
		fmt.Fprintf(b, "%s[]\n", prefix)
		return
	}
	for _, value := range values {
		fmt.Fprintf(b, "%s- %q\n", prefix, value)
	}
}
