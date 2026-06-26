package runtimeconfig

import (
	"fmt"
	"net"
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
	loopback := listenIsLoopback(cfg.Server.Listen)
	switch cfg.Security.UI.Mode {
	case UIModeLocalDev:
		if !loopback {
			checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "local_dev_non_loopback", Message: "local_dev mode is listening on a non-loopback address"})
		} else {
			checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "ui_local_dev", Message: "UI mode local_dev"})
		}
	case UIModeReadOnly:
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "ui_read_only", Message: "UI mode read_only blocks runtime mutations"})
	case UIModeAdmin:
		if !cfg.Security.IngestToken.Enabled && !loopback {
			checks = append(checks, DoctorCheck{Level: DoctorError, Code: "admin_without_token_non_loopback", Message: "admin mode on non-loopback listen requires ingest token enforcement"})
		} else {
			checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "ui_admin", Message: "UI mode admin"})
		}
	}
	if !cfg.Security.IngestToken.Enabled {
		level := DoctorWarn
		message := "ingest token disabled; keep this local or read_only"
		if cfg.Security.UI.Mode == UIModeReadOnly {
			level = DoctorOK
			message = "ingest token disabled but UI mode read_only blocks runtime mutations"
		}
		checks = append(checks, DoctorCheck{Level: level, Code: "ingest_token_disabled", Message: message})
	} else if os.Getenv(cfg.Security.IngestToken.Env) == "" {
		checks = append(checks, DoctorCheck{Level: DoctorError, Code: "ingest_token_env_unset", Message: fmt.Sprintf("ingest token env %s is not set", cfg.Security.IngestToken.Env)})
	} else {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "ingest_token_enabled", Message: "ingest token enabled and env var is set"})
	}
	if cfg.Server.CORS.Enabled {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "cors_enabled", Message: "CORS enabled with configured origins"})
		for _, origin := range cfg.Server.CORS.AllowedOrigins {
			if origin == "*" {
				checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "cors_wildcard", Message: "CORS enabled with wildcard origin"})
			}
		}
	} else {
		checks = append(checks, DoctorCheck{Level: DoctorOK, Code: "cors_disabled", Message: "CORS disabled"})
	}
	if cfg.Limits.MaxRequestBytes > 10*1024*1024 {
		checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "request_limit_high", Message: "max_request_bytes is high for the baseline runtime"})
	}
	if cfg.Limits.MaxBatchLines > 10000 {
		checks = append(checks, DoctorCheck{Level: DoctorWarn, Code: "batch_limit_high", Message: "max_batch_lines is high for the baseline runtime"})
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

func listenIsLoopback(listen string) bool {
	host, _, err := net.SplitHostPort(listen)
	if err != nil {
		return false
	}
	if host == "" || host == "0.0.0.0" || host == "::" || host == "[::]" {
		return false
	}
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	return ip != nil && ip.IsLoopback()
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
