package runtimeconfig

import "os"

type Status struct {
	Version string       `json:"version"`
	Source  ConfigSource `json:"source"`
	Server  struct {
		Listen string `json:"listen"`
	} `json:"server"`
	Schema struct {
		Path          string `json:"path"`
		ReloadEnabled bool   `json:"reload_enabled"`
	} `json:"schema"`
	Storage struct {
		Mode string `json:"mode"`
	} `json:"storage"`
	Redaction struct {
		Enabled     bool `json:"enabled"`
		FieldsCount int  `json:"fields_count"`
	} `json:"redaction"`
	Metrics struct {
		Enabled       bool     `json:"enabled"`
		Path          string   `json:"path"`
		AllowedLabels []string `json:"allowed_labels"`
	} `json:"metrics"`
	Security struct {
		UIMode              string `json:"ui_mode"`
		IngestTokenEnabled  bool   `json:"ingest_token_enabled"`
		IngestTokenEnv      string `json:"ingest_token_env"`
		IngestTokenValueSet bool   `json:"ingest_token_value_set"`
	} `json:"security"`
	Limits struct {
		MaxLineBytes    int `json:"max_line_bytes"`
		MaxBatchLines   int `json:"max_batch_lines"`
		MaxRequestBytes int `json:"max_request_bytes"`
	} `json:"limits"`
	Sources struct {
		Configured int `json:"configured"`
		Enabled    int `json:"enabled"`
		Disabled   int `json:"disabled"`
	} `json:"sources"`
	Reload struct {
		Schema       string `json:"schema"`
		Sources      string `json:"sources"`
		ServerListen string `json:"server_listen"`
		Metrics      string `json:"metrics"`
		Redaction    string `json:"redaction"`
		Security     string `json:"security"`
	} `json:"reload"`
	Warnings []StatusWarning `json:"warnings"`
}

func SafeStatus(resolved Resolved) Status {
	cfg := resolved.Config
	status := Status{
		Version:  cfg.Version,
		Source:   resolved.Source,
		Warnings: resolved.Warnings,
	}
	status.Server.Listen = cfg.Server.Listen
	status.Schema.Path = cfg.Schema.Path
	status.Schema.ReloadEnabled = cfg.Schema.Reload.Enabled
	status.Storage.Mode = cfg.Storage.Mode
	status.Redaction.Enabled = cfg.Redaction.Enabled
	status.Redaction.FieldsCount = len(cfg.Redaction.Fields)
	status.Metrics.Enabled = cfg.Metrics.Enabled
	status.Metrics.Path = cfg.Metrics.Path
	status.Metrics.AllowedLabels = append([]string{}, cfg.Metrics.AllowedLabels...)
	status.Security.UIMode = cfg.Security.UI.Mode
	status.Security.IngestTokenEnabled = cfg.Security.IngestToken.Enabled
	status.Security.IngestTokenEnv = cfg.Security.IngestToken.Env
	status.Security.IngestTokenValueSet = cfg.Security.IngestToken.Env != "" && os.Getenv(cfg.Security.IngestToken.Env) != ""
	status.Limits.MaxLineBytes = cfg.Limits.MaxLineBytes
	status.Limits.MaxBatchLines = cfg.Limits.MaxBatchLines
	status.Limits.MaxRequestBytes = cfg.Limits.MaxRequestBytes
	for _, source := range cfg.Sources {
		status.Sources.Configured++
		if source.Enabled {
			status.Sources.Enabled++
		} else {
			status.Sources.Disabled++
		}
	}
	status.Reload.Schema = "reloadable"
	status.Reload.Sources = "restart_required"
	status.Reload.ServerListen = "restart_required"
	status.Reload.Metrics = "restart_required"
	status.Reload.Redaction = "restart_required"
	status.Reload.Security = "restart_required"
	return status
}
