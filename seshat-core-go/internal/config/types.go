package runtimeconfig

import "time"

const SupportedVersion = "seshat.io/v1alpha1"

type RuntimeConfig struct {
	Version      string             `json:"version" yaml:"version"`
	Server       ServerConfig       `json:"server" yaml:"server"`
	Schema       SchemaConfig       `json:"schema" yaml:"schema"`
	Sources      []SourceConfig     `json:"sources" yaml:"sources"`
	Redaction    RedactionConfig    `json:"redaction" yaml:"redaction"`
	Metrics      MetricsConfig      `json:"metrics" yaml:"metrics"`
	Storage      StorageConfig      `json:"storage" yaml:"storage"`
	Security     SecurityConfig     `json:"security" yaml:"security"`
	Limits       LimitsConfig       `json:"limits" yaml:"limits"`
	Integrations IntegrationsConfig `json:"integrations" yaml:"integrations"`
}

type ServerConfig struct {
	Listen    string     `json:"listen" yaml:"listen"`
	UIEnabled bool       `json:"ui_enabled" yaml:"ui_enabled"`
	CORS      CORSConfig `json:"cors" yaml:"cors"`
}

type CORSConfig struct {
	Enabled        bool     `json:"enabled" yaml:"enabled"`
	AllowedOrigins []string `json:"allowed_origins" yaml:"allowed_origins"`
}

type SchemaConfig struct {
	Path   string             `json:"path" yaml:"path"`
	Reload SchemaReloadConfig `json:"reload" yaml:"reload"`
}

type SchemaReloadConfig struct {
	Enabled             bool `json:"enabled" yaml:"enabled"`
	ValidateBeforeApply bool `json:"validate_before_apply" yaml:"validate_before_apply"`
}

type SourceConfig struct {
	Name    string               `json:"name" yaml:"name"`
	Type    string               `json:"type" yaml:"type"`
	Service string               `json:"service" yaml:"service"`
	Enabled bool                 `json:"enabled" yaml:"enabled"`
	Config  FileTailSourceConfig `json:"config" yaml:"config"`
}

type FileTailSourceConfig struct {
	Path           string `json:"path" yaml:"path"`
	StartAt        string `json:"start_at" yaml:"start_at"`
	PollIntervalMS int    `json:"poll_interval_ms" yaml:"poll_interval_ms"`
}

type RedactionConfig struct {
	Enabled    bool     `json:"enabled" yaml:"enabled"`
	FailOnLeak bool     `json:"fail_on_leak" yaml:"fail_on_leak"`
	Fields     []string `json:"fields" yaml:"fields"`
}

type MetricsConfig struct {
	Enabled         bool     `json:"enabled" yaml:"enabled"`
	Path            string   `json:"path" yaml:"path"`
	Prefix          string   `json:"prefix" yaml:"prefix"`
	AllowedLabels   []string `json:"allowed_labels" yaml:"allowed_labels"`
	ForbiddenLabels []string `json:"forbidden_labels" yaml:"forbidden_labels"`
}

type StorageConfig struct {
	CheckpointPath string                 `json:"-" yaml:"checkpoint_path"`
	Mode           string                 `json:"mode" yaml:"mode"`
	Retention      StorageRetentionConfig `json:"retention" yaml:"retention"`
}

type StorageRetentionConfig struct {
	SemanticEvents int `json:"semantic_events" yaml:"semantic_events"`
}

type SecurityConfig struct {
	DisableDemo bool              `json:"disable_demo" yaml:"disable_demo"`
	FileRoots   []string          `json:"file_roots" yaml:"file_roots"`
	IngestToken IngestTokenConfig `json:"ingest_token" yaml:"ingest_token"`
	UI          UIConfig          `json:"ui" yaml:"ui"`
}

type IngestTokenConfig struct {
	Enabled bool   `json:"enabled" yaml:"enabled"`
	Env     string `json:"env" yaml:"env"`
}

type UIConfig struct {
	Mode string `json:"mode" yaml:"mode"`
}

const (
	UIModeLocalDev = "local_dev"
	UIModeReadOnly = "read_only"
	UIModeAdmin    = "admin"
)

type LimitsConfig struct {
	MaxLineBytes            int `json:"max_line_bytes" yaml:"max_line_bytes"`
	MaxBatchLines           int `json:"max_batch_lines" yaml:"max_batch_lines"`
	MaxRequestBytes         int `json:"max_request_bytes" yaml:"max_request_bytes"`
	SourcePollIntervalMinMS int `json:"source_poll_interval_min_ms" yaml:"source_poll_interval_min_ms"`
	SourcePollIntervalMaxMS int `json:"source_poll_interval_max_ms" yaml:"source_poll_interval_max_ms"`
}

type IntegrationsConfig struct {
	Prometheus IntegrationToggleConfig `json:"prometheus" yaml:"prometheus"`
	Grafana    IntegrationURLConfig    `json:"grafana" yaml:"grafana"`
	Lab        IntegrationURLConfig    `json:"lab" yaml:"lab"`
}

type IntegrationToggleConfig struct {
	Enabled bool `json:"enabled" yaml:"enabled"`
}

type IntegrationURLConfig struct {
	Enabled bool   `json:"enabled" yaml:"enabled"`
	URL     string `json:"url" yaml:"url"`
}

type Overrides struct {
	ConfigPath string
	Listen     string
	SchemaPath string
}

type ConfigSource struct {
	Path     string `json:"path"`
	Loaded   bool   `json:"loaded"`
	Explicit bool   `json:"explicit"`
}

type Resolved struct {
	Config   RuntimeConfig
	Source   ConfigSource
	Warnings []StatusWarning
	LoadedAt time.Time
}

type ValidationIssue struct {
	Path    string
	Message string
}

type DoctorLevel string

const (
	DoctorOK    DoctorLevel = "OK"
	DoctorWarn  DoctorLevel = "WARN"
	DoctorError DoctorLevel = "ERROR"
)

type DoctorCheck struct {
	Level   DoctorLevel `json:"level"`
	Code    string      `json:"code"`
	Message string      `json:"message"`
}

type StatusWarning struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func DefaultConfig() RuntimeConfig {
	return RuntimeConfig{
		Version: SupportedVersion,
		Server: ServerConfig{
			Listen:    "127.0.0.1:8080",
			UIEnabled: true,
			CORS: CORSConfig{
				Enabled:        true,
				AllowedOrigins: []string{"http://localhost:5173", "http://127.0.0.1:5173"},
			},
		},
		Schema: SchemaConfig{
			Path: "./examples/events.yaml",
			Reload: SchemaReloadConfig{
				Enabled:             false,
				ValidateBeforeApply: true,
			},
		},
		Sources: []SourceConfig{},
		Redaction: RedactionConfig{
			Enabled:    true,
			FailOnLeak: false,
			Fields:     []string{"email", "ip", "token", "user_id", "order_id", "request_id"},
		},
		Metrics: MetricsConfig{
			Enabled: true,
			Path:    "/metrics",
			Prefix:  "seshat",
			AllowedLabels: []string{
				"event_type",
				"severity",
				"component",
				"service",
				"field_type",
				"source_type",
				"status",
				"reason",
			},
			ForbiddenLabels: []string{
				"email",
				"token",
				"user_id",
				"order_id",
				"request_id",
				"trace_id",
				"raw_log",
				"file_path",
				"source_id",
				"source_name",
			},
		},
		Storage: StorageConfig{
			Mode: "memory",
			Retention: StorageRetentionConfig{
				SemanticEvents: 500,
			},
		},
		Security: SecurityConfig{
			IngestToken: IngestTokenConfig{
				Enabled: false,
				Env:     "SESHAT_INGEST_TOKEN",
			},
			UI: UIConfig{Mode: "local_dev"},
		},
		Limits: LimitsConfig{
			MaxLineBytes:            16384,
			MaxBatchLines:           1000,
			MaxRequestBytes:         1048576,
			SourcePollIntervalMinMS: 250,
			SourcePollIntervalMaxMS: 60000,
		},
		Integrations: IntegrationsConfig{
			Prometheus: IntegrationToggleConfig{Enabled: true},
			Grafana:    IntegrationURLConfig{Enabled: true, URL: "http://localhost:3000"},
			Lab:        IntegrationURLConfig{Enabled: false, URL: "http://localhost:8090"},
		},
	}
}
