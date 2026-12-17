package runtimeconfig

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/filepolicy"
)

var envNamePattern = regexp.MustCompile(`^[A-Z_][A-Z0-9_]*$`)
var metricsPathPattern = regexp.MustCompile(`^/[a-zA-Z0-9._~/-]+$`)

func ValidateRawYAML(raw string) error {
	for lineNumber, rawLine := range strings.Split(raw, "\n") {
		line := strings.TrimSpace(strings.Split(rawLine, "#")[0])
		if line == "" {
			continue
		}
		for _, key := range []string{"ingest_token", "token", "api_key", "password", "secret"} {
			prefix := key + ":"
			if strings.HasPrefix(line, prefix) {
				value := strings.TrimSpace(strings.TrimPrefix(line, prefix))
				if value != "" && value != "{}" && value != "[]" {
					return fmt.Errorf("config validation failed: line %d: do not store secret literal %q in seshat.yaml; use env references", lineNumber+1, key)
				}
			}
		}
	}
	return nil
}

func Validate(cfg RuntimeConfig) []ValidationIssue {
	issues := []ValidationIssue{}
	if !cfg.Redaction.Enabled {
		issues = append(issues, ValidationIssue{Path: "redaction.enabled", Message: "redaction cannot be disabled"})
	}
	if cfg.Redaction.FailOnLeak {
		issues = append(issues, ValidationIssue{Path: "redaction.fail_on_leak", Message: "strict leak detection is unsupported"})
	}
	for _, field := range cfg.Redaction.Fields {
		switch field {
		case "email", "ip", "token", "user_id", "order_id", "request_id", "secret", "password", "api_key", "access_token", "refresh_token", "payment_id", "refund_id", "customer_id", "uuid":
		default:
			issues = append(issues, ValidationIssue{Path: "redaction.fields", Message: "unsupported redaction field"})
		}
	}
	if cfg.Version != SupportedVersion {
		issues = append(issues, ValidationIssue{Path: "version", Message: "unsupported config version"})
	}
	if err := validateListen(cfg.Server.Listen); err != nil {
		issues = append(issues, ValidationIssue{Path: "server.listen", Message: err.Error()})
	}
	if strings.TrimSpace(cfg.Schema.Path) == "" {
		issues = append(issues, ValidationIssue{Path: "schema.path", Message: "schema path is required"})
	}
	issues = append(issues, validateCORS(cfg.Server.CORS)...)
	issues = append(issues, validateSources(cfg)...)
	issues = append(issues, validateMetrics(cfg.Metrics)...)
	if file := cfg.Storage.CheckpointPath; file != "" {
		_, _, inside := filepolicy.Resolve(file, cfg.Security.FileRoots)
		dir, err := os.Stat(filepath.Dir(file))
		if !filepath.IsAbs(file) || inside || err != nil || !dir.IsDir() {
			issues = append(issues, ValidationIssue{Path: "storage.checkpoint_path", Message: "use an absolute file path in an existing private directory outside log roots"})
		}
	}
	if cfg.Storage.Mode != "memory" {
		issues = append(issues, ValidationIssue{Path: "storage.mode", Message: "only memory storage is supported"})
	}
	if cfg.Security.UI.Mode != UIModeLocalDev && cfg.Security.UI.Mode != UIModeReadOnly && cfg.Security.UI.Mode != UIModeAdmin {
		issues = append(issues, ValidationIssue{Path: "security.ui.mode", Message: "must be local_dev, read_only, or admin"})
	}
	if cfg.Security.UI.Mode == UIModeAdmin && !cfg.Security.IngestToken.Enabled && !listenIsLoopback(cfg.Server.Listen) {
		issues = append(issues, ValidationIssue{Path: "security.ingest_token.enabled", Message: "admin mode on non-loopback listen requires ingest token enforcement"})
	}
	if cfg.Security.IngestToken.Enabled {
		if strings.TrimSpace(cfg.Security.IngestToken.Env) == "" {
			issues = append(issues, ValidationIssue{Path: "security.ingest_token.env", Message: "enabled ingest token must reference an env var"})
		} else if !envNamePattern.MatchString(cfg.Security.IngestToken.Env) {
			issues = append(issues, ValidationIssue{Path: "security.ingest_token.env", Message: "env var name must be uppercase snake case"})
		} else if strings.TrimSpace(os.Getenv(cfg.Security.IngestToken.Env)) == "" {
			issues = append(issues, ValidationIssue{Path: "security.ingest_token.env", Message: "enabled ingest token env var is not set"})
		}
	}
	issues = append(issues, validateLimits(cfg.Limits)...)
	issues = append(issues, validateIntegrationURL("integrations.grafana.url", cfg.Integrations.Grafana.Enabled, cfg.Integrations.Grafana.URL)...)
	issues = append(issues, validateIntegrationURL("integrations.lab.url", cfg.Integrations.Lab.Enabled, cfg.Integrations.Lab.URL)...)
	return issues
}

func validateListen(value string) error {
	if strings.TrimSpace(value) == "" {
		return fmt.Errorf("listen address is required")
	}
	host, portText, err := net.SplitHostPort(value)
	if err != nil {
		return fmt.Errorf("must be host:port")
	}
	if host != "" {
		if net.ParseIP(host) == nil && host != "localhost" {
			return fmt.Errorf("host must be an IP address, localhost, or empty")
		}
	}
	port, err := strconv.Atoi(portText)
	if err != nil || port <= 0 || port > 65535 {
		return fmt.Errorf("port must be between 1 and 65535")
	}
	return nil
}

func validateSources(cfg RuntimeConfig) []ValidationIssue {
	issues := []ValidationIssue{}
	seen := map[string]bool{}
	for index, source := range cfg.Sources {
		base := fmt.Sprintf("sources.%d", index)
		if strings.TrimSpace(source.Name) == "" {
			issues = append(issues, ValidationIssue{Path: base + ".name", Message: "source name is required"})
		}
		if seen[source.Name] {
			issues = append(issues, ValidationIssue{Path: base + ".name", Message: "duplicate source name"})
		}
		seen[source.Name] = true
		if source.Type != "file_tail" {
			issues = append(issues, ValidationIssue{Path: base + ".type", Message: "only file_tail sources are supported in Stage 3"})
			continue
		}
		if strings.TrimSpace(source.Config.Path) == "" {
			issues = append(issues, ValidationIssue{Path: base + ".config.path", Message: "file_tail path is required"})
		}
		if _, _, ok := filepolicy.Resolve(source.Config.Path, cfg.Security.FileRoots); !ok {
			issues = append(issues, ValidationIssue{Path: base + ".config.path", Message: "source must be inside security.file_roots"})
		}
		if source.Config.StartAt != "end" && source.Config.StartAt != "beginning" {
			issues = append(issues, ValidationIssue{Path: base + ".config.start_at", Message: "must be end or beginning"})
		}
		if source.Config.PollIntervalMS < cfg.Limits.SourcePollIntervalMinMS || source.Config.PollIntervalMS > cfg.Limits.SourcePollIntervalMaxMS {
			issues = append(issues, ValidationIssue{Path: base + ".config.poll_interval_ms", Message: fmt.Sprintf("must be between %d and %d", cfg.Limits.SourcePollIntervalMinMS, cfg.Limits.SourcePollIntervalMaxMS)})
		}
		if source.Service != safeLabelValue(source.Service) {
			issues = append(issues, ValidationIssue{Path: base + ".service", Message: "service label must be sanitized and bounded"})
		}
		if len(source.Service) > 64 {
			issues = append(issues, ValidationIssue{Path: base + ".service", Message: "service label is too long"})
		}
	}
	return issues
}

func validateCORS(cors CORSConfig) []ValidationIssue {
	issues := []ValidationIssue{}
	if !cors.Enabled {
		return issues
	}
	if len(cors.AllowedOrigins) == 0 {
		return []ValidationIssue{{Path: "server.cors.allowed_origins", Message: "CORS enabled requires at least one allowed origin"}}
	}
	for index, origin := range cors.AllowedOrigins {
		path := fmt.Sprintf("server.cors.allowed_origins.%d", index)
		origin = strings.TrimSpace(origin)
		if origin == "" {
			issues = append(issues, ValidationIssue{Path: path, Message: "origin cannot be empty"})
			continue
		}
		if origin == "*" {
			continue
		}
		parsed, err := url.ParseRequestURI(origin)
		if err != nil || parsed.Scheme == "" || parsed.Host == "" {
			issues = append(issues, ValidationIssue{Path: path, Message: "origin must be * or an absolute http(s) URL"})
			continue
		}
		if parsed.Scheme != "http" && parsed.Scheme != "https" {
			issues = append(issues, ValidationIssue{Path: path, Message: "origin scheme must be http or https"})
		}
	}
	return issues
}

func validateMetrics(metrics MetricsConfig) []ValidationIssue {
	issues := []ValidationIssue{}
	// ServeMux interprets wildcards and panics on conflicting or invalid routes.
	if !metricsPathPattern.MatchString(metrics.Path) || path.Clean(metrics.Path) != metrics.Path ||
		metrics.Path == "/health" || metrics.Path == "/api" || strings.HasPrefix(metrics.Path, "/api/") {
		issues = append(issues, ValidationIssue{Path: "metrics.path", Message: "use a literal absolute path outside /api and /health, e.g. /metrics"})
	}
	if metrics.Prefix != "seshat" {
		issues = append(issues, ValidationIssue{Path: "metrics.prefix", Message: "only seshat metric prefix is supported in Stage 3"})
	}
	safeLabels := map[string]bool{
		"event_type":  true,
		"severity":    true,
		"component":   true,
		"service":     true,
		"field_type":  true,
		"source_type": true,
		"status":      true,
		"reason":      true,
		"source":      true,
		"mode":        true,
	}
	required := map[string]bool{
		"event_type": true,
		"severity":   true,
		"component":  true,
		"service":    true,
		"field_type": true,
	}
	for _, label := range metrics.AllowedLabels {
		if !safeLabels[label] {
			issues = append(issues, ValidationIssue{Path: "metrics.allowed_labels", Message: fmt.Sprintf("label %q is not in the safe label set", label)})
		}
	}
	for _, label := range metrics.ForbiddenLabels {
		if required[label] {
			issues = append(issues, ValidationIssue{Path: "metrics.forbidden_labels", Message: fmt.Sprintf("required label %q cannot be forbidden", label)})
		}
	}
	return issues
}

func validateLimits(limits LimitsConfig) []ValidationIssue {
	issues := []ValidationIssue{}
	if limits.MaxLineBytes <= 0 {
		issues = append(issues, ValidationIssue{Path: "limits.max_line_bytes", Message: "must be positive"})
	} else if limits.MaxLineBytes > limits.MaxRequestBytes {
		issues = append(issues, ValidationIssue{Path: "limits.max_line_bytes", Message: "must not exceed max_request_bytes"})
	}
	if limits.MaxBatchLines <= 0 {
		issues = append(issues, ValidationIssue{Path: "limits.max_batch_lines", Message: "must be positive"})
	}
	if limits.MaxRequestBytes <= 0 {
		issues = append(issues, ValidationIssue{Path: "limits.max_request_bytes", Message: "must be positive"})
	} else if limits.MaxRequestBytes < 1024 {
		issues = append(issues, ValidationIssue{Path: "limits.max_request_bytes", Message: "must be at least 1024 bytes"})
	}
	if limits.SourcePollIntervalMinMS <= 0 {
		issues = append(issues, ValidationIssue{Path: "limits.source_poll_interval_min_ms", Message: "must be positive"})
	}
	if limits.SourcePollIntervalMaxMS < limits.SourcePollIntervalMinMS {
		issues = append(issues, ValidationIssue{Path: "limits.source_poll_interval_max_ms", Message: "must be greater than or equal to min"})
	}
	return issues
}

func validateIntegrationURL(path string, enabled bool, value string) []ValidationIssue {
	if !enabled {
		return nil
	}
	parsed, err := url.ParseRequestURI(value)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return []ValidationIssue{{Path: path, Message: "enabled integration URL must be absolute"}}
	}
	return nil
}

func safeLabelValue(input string) string {
	value := strings.ToLower(strings.TrimSpace(input))
	if value == "" {
		return ""
	}
	builder := strings.Builder{}
	lastDash := false
	for _, ch := range value {
		allowed := (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch == '_' || ch == '-'
		if allowed {
			builder.WriteRune(ch)
			lastDash = ch == '-'
		} else if !lastDash {
			builder.WriteRune('-')
			lastDash = true
		}
		if builder.Len() >= 64 {
			break
		}
	}
	return strings.Trim(builder.String(), "-")
}
