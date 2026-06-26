package runtimeconfig

import (
	"fmt"
	"os"
	"strings"
)

func Doctor(cfg RuntimeConfig, source ConfigSource) []DoctorCheck {
	checks := []DoctorCheck{}
	if issues := Validate(cfg); len(issues) > 0 {
		for _, issue := range issues {
			checks = append(checks, DoctorCheck{Level: DoctorError, Code: "validation_error", Message: issue.Path + ": " + issue.Message})
		}
		return checks
	}

	checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "version_supported", Message: "config version supported"})
	if source.Loaded {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "config_loaded", Message: "runtime config file loaded"})
	} else {
		checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "defaults_only", Message: "no seshat.yaml loaded; runtime is using built-in defaults"})
	}
	if cfg.Schema.Path != "" {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "schema_path_configured", Message: "schema path configured"})
	}
	if cfg.Storage.Mode == "memory" {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "storage_memory", Message: "storage mode memory"})
	}
	if labelsSafe(cfg.Metrics.AllowedLabels) {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "metrics_labels_bounded", Message: "metrics labels are bounded"})
	}
	if cfg.Redaction.Enabled {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "redaction_enabled", Message: "redaction enabled"})
	} else {
		checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "redaction_disabled", Message: "redaction disabled; this is unsafe outside isolated tests"})
	}
	if cfg.Security.UI.Mode == "local_dev" {
		checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "ui_local_dev", Message: "UI mode is local_dev until Stage 4 Security Baseline"})
	}
	if !cfg.Security.IngestToken.Enabled {
		checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "ingest_token_disabled", Message: "ingest token disabled; Stage 4 will add enforcement"})
	} else if os.Getenv(cfg.Security.IngestToken.Env) == "" {
		checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "ingest_token_env_unset", Message: fmt.Sprintf("ingest token env %s is not set", cfg.Security.IngestToken.Env)})
	}
	if cfg.Server.CORS.Enabled {
		for _, origin := range cfg.Server.CORS.AllowedOrigins {
			if origin == "*" {
				checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "cors_wildcard", Message: "CORS enabled with wildcard origin"})
			}
		}
	}
	for _, source := range cfg.Sources {
		if source.Type == "file_tail" {
			if _, err := os.Stat(source.Config.Path); err != nil {
				checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "source_path_missing", Message: fmt.Sprintf("source %q path does not exist yet", source.Name)})
			}
			lower := strings.ToLower(source.Config.Path)
			if strings.Contains(lower, "/tmp/") || strings.Contains(lower, "\\temp\\") || strings.Contains(lower, "\\tmp\\") {
				checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "source_path_temp", Message: fmt.Sprintf("source %q path appears to be inside a temp directory", source.Name)})
			}
			if source.Config.PollIntervalMS <= cfg.Limits.SourcePollIntervalMinMS {
				checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "source_poll_low", Message: fmt.Sprintf("source %q uses the minimum poll interval", source.Name)})
			}
		}
	}
	return checks
}

func labelsSafe(labels []string) bool {
	for _, label := range labels {
		switch label {
		case "event_type", "severity", "component", "service", "field_type", "source_type", "status", "reason", "source":
		default:
			return false
		}
	}
	return true
}
