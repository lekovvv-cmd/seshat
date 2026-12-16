package runtimeconfig

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

const defaultConfigPath = "seshat.yaml"

func LoadWithOverrides(overrides Overrides) (Resolved, error) {
	cfg := DefaultConfig()
	path, explicit := selectConfigPath(overrides.ConfigPath)
	source := ConfigSource{Path: path, Explicit: explicit}
	if path != "" {
		resolvedPath := resolveConfigPath(path)
		data, err := os.ReadFile(resolvedPath)
		if err != nil {
			if explicit || !os.IsNotExist(err) {
				return Resolved{}, fmt.Errorf("could not read config %q: %w", path, err)
			}
		} else {
			raw := string(data)
			if err := ValidateRawYAML(raw); err != nil {
				return Resolved{}, err
			}
			if err := parseRuntimeConfigYAML(raw, &cfg); err != nil {
				return Resolved{}, fmt.Errorf("invalid YAML config %q: %w", path, err)
			}
			source.Loaded = true
		}
	}

	if err := applyEnvOverrides(&cfg); err != nil {
		return Resolved{}, err
	}
	applyCLIOverrides(&cfg, overrides)
	Normalize(&cfg)
	if issues := Validate(cfg); len(issues) > 0 {
		return Resolved{}, issuesError(issues)
	}
	checks := Doctor(cfg, source)
	resolved := Resolved{
		Config:   cfg,
		Source:   source,
		Warnings: warningChecks(checks),
		LoadedAt: time.Now().UTC(),
	}
	return resolved, nil
}

func LoadDefault() (Resolved, error) {
	return LoadWithOverrides(Overrides{})
}

func Normalize(cfg *RuntimeConfig) {
	if strings.TrimSpace(cfg.Version) == "" {
		cfg.Version = SupportedVersion
	}
	if strings.TrimSpace(cfg.Server.Listen) == "" {
		cfg.Server.Listen = DefaultConfig().Server.Listen
	}
	if strings.TrimSpace(cfg.Schema.Path) == "" {
		cfg.Schema.Path = "./examples/events.yaml"
	}
	if strings.TrimSpace(cfg.Metrics.Path) == "" {
		cfg.Metrics.Path = "/metrics"
	}
	if strings.TrimSpace(cfg.Metrics.Prefix) == "" {
		cfg.Metrics.Prefix = "seshat"
	}
	if len(cfg.Metrics.AllowedLabels) == 0 {
		cfg.Metrics.AllowedLabels = DefaultConfig().Metrics.AllowedLabels
	}
	if len(cfg.Metrics.ForbiddenLabels) == 0 {
		cfg.Metrics.ForbiddenLabels = DefaultConfig().Metrics.ForbiddenLabels
	}
	if strings.TrimSpace(cfg.Storage.Mode) == "" {
		cfg.Storage.Mode = "memory"
	}
	if cfg.Storage.Retention.SemanticEvents <= 0 {
		cfg.Storage.Retention.SemanticEvents = 500
	}
	if strings.TrimSpace(cfg.Security.IngestToken.Env) == "" {
		cfg.Security.IngestToken.Env = "SESHAT_INGEST_TOKEN"
	}
	if strings.TrimSpace(cfg.Security.UI.Mode) == "" {
		cfg.Security.UI.Mode = UIModeLocalDev
	}
	cfg.Security.UI.Mode = strings.ToLower(strings.TrimSpace(cfg.Security.UI.Mode))
	if cfg.Limits.MaxLineBytes <= 0 {
		cfg.Limits.MaxLineBytes = 16384
	}
	if cfg.Limits.MaxBatchLines <= 0 {
		cfg.Limits.MaxBatchLines = 1000
	}
	if cfg.Limits.MaxRequestBytes <= 0 {
		cfg.Limits.MaxRequestBytes = 1048576
	}
	if cfg.Limits.SourcePollIntervalMinMS <= 0 {
		cfg.Limits.SourcePollIntervalMinMS = 250
	}
	if cfg.Limits.SourcePollIntervalMaxMS <= 0 {
		cfg.Limits.SourcePollIntervalMaxMS = 60000
	}
	if strings.TrimSpace(cfg.Integrations.Grafana.URL) == "" {
		cfg.Integrations.Grafana.URL = "http://localhost:3000"
	}
	if strings.TrimSpace(cfg.Integrations.Lab.URL) == "" {
		cfg.Integrations.Lab.URL = "http://localhost:8090"
	}
	for index := range cfg.Sources {
		source := &cfg.Sources[index]
		if strings.TrimSpace(source.Type) == "" {
			source.Type = "file_tail"
		}
		source.Type = strings.ToLower(strings.TrimSpace(source.Type))
		source.Name = strings.TrimSpace(source.Name)
		source.Service = safeLabelValue(source.Service)
		if strings.TrimSpace(source.Config.StartAt) == "" {
			source.Config.StartAt = "end"
		}
		source.Config.StartAt = strings.ToLower(strings.TrimSpace(source.Config.StartAt))
		if source.Config.PollIntervalMS == 0 {
			source.Config.PollIntervalMS = 1000
		}
	}
}

func selectConfigPath(cliPath string) (string, bool) {
	if strings.TrimSpace(cliPath) != "" {
		return strings.TrimSpace(cliPath), true
	}
	if envPath := strings.TrimSpace(os.Getenv("SESHAT_CONFIG")); envPath != "" {
		return envPath, true
	}
	return defaultConfigPath, false
}

func applyEnvOverrides(cfg *RuntimeConfig) error {
	if value := strings.TrimSpace(os.Getenv("SESHAT_LISTEN")); value != "" {
		cfg.Server.Listen = value
	}
	if value := strings.TrimSpace(os.Getenv("SESHAT_SCHEMA_PATH")); value != "" {
		cfg.Schema.Path = value
	}
	if value := strings.TrimSpace(os.Getenv("SESHAT_METRICS_ENABLED")); value != "" {
		parsed, err := strconv.ParseBool(value)
		if err != nil {
			return fmt.Errorf("invalid SESHAT_METRICS_ENABLED: %w", err)
		}
		cfg.Metrics.Enabled = parsed
	}
	if value := strings.TrimSpace(os.Getenv("SESHAT_METRICS_PATH")); value != "" {
		cfg.Metrics.Path = value
	}
	if value := strings.TrimSpace(os.Getenv("SESHAT_STORAGE_MODE")); value != "" {
		cfg.Storage.Mode = value
	}
	if value := strings.TrimSpace(os.Getenv("SESHAT_UI_MODE")); value != "" {
		cfg.Security.UI.Mode = value
	}
	return nil
}

func applyCLIOverrides(cfg *RuntimeConfig, overrides Overrides) {
	if strings.TrimSpace(overrides.Listen) != "" {
		cfg.Server.Listen = strings.TrimSpace(overrides.Listen)
	}
	if strings.TrimSpace(overrides.SchemaPath) != "" {
		cfg.Schema.Path = strings.TrimSpace(overrides.SchemaPath)
	}
}

func resolveConfigPath(input string) string {
	if filepath.IsAbs(input) {
		return input
	}
	if _, err := os.Stat(input); err == nil {
		return input
	}
	if root, err := schema.ResolveProjectRoot(); err == nil {
		return filepath.Join(root, input)
	}
	return input
}

func warningChecks(checks []DoctorCheck) []StatusWarning {
	warnings := []StatusWarning{}
	for _, check := range checks {
		if check.Level == DoctorWarn {
			warnings = append(warnings, StatusWarning{Code: check.Code, Message: check.Message})
		}
	}
	return warnings
}

func issuesError(issues []ValidationIssue) error {
	messages := make([]string, 0, len(issues))
	for _, issue := range issues {
		if issue.Path == "" {
			messages = append(messages, issue.Message)
		} else {
			messages = append(messages, issue.Path+": "+issue.Message)
		}
	}
	return fmt.Errorf("config validation failed: %s", strings.Join(messages, "; "))
}
