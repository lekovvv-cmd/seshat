package runtimeconfig

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDefaultConfigValidates(t *testing.T) {
	cfg := DefaultConfig()
	Normalize(&cfg)
	if !listenIsLoopback(cfg.Server.Listen) {
		t.Fatal("local defaults must bind to loopback")
	}
	if issues := Validate(cfg); len(issues) > 0 {
		t.Fatalf("default config should validate: %+v", issues)
	}
}

func TestMetricsPathValidation(t *testing.T) {
	cfg := DefaultConfig()
	for _, path := range []string{"/health", "/api", "/api/events", "/", "/foo/{name}", "/foo//metrics", "/../metrics", "/metrics?foo"} {
		cfg.Metrics.Path = path
		if issues := Validate(cfg); len(issues) != 1 || issues[0].Path != "metrics.path" {
			t.Errorf("expected a metrics.path error for %q, got %+v", path, issues)
		}
	}
	cfg.Metrics.Path = "/internal/v1/metrics"
	if issues := Validate(cfg); len(issues) != 0 {
		t.Fatalf("valid custom path rejected: %+v", issues)
	}
}

func TestYAMLConfigLoads(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
server:
  listen: "127.0.0.1:18080"
schema:
  path: "./examples/events.yaml"
security:
  file_roots:
    - "./tmp"
sources:
  - name: "local-app-log"
    type: "file_tail"
    service: "app"
    enabled: false
    config:
      path: "./tmp/app.log"
      start_at: "end"
      poll_interval_ms: 250
`)
	resolved, err := LoadWithOverrides(Overrides{ConfigPath: path})
	if err != nil {
		t.Fatal(err)
	}
	if !resolved.Source.Loaded || !resolved.Source.Explicit {
		t.Fatalf("expected explicit loaded config source: %+v", resolved.Source)
	}
	if resolved.Config.Server.Listen != "127.0.0.1:18080" {
		t.Fatalf("unexpected listen: %s", resolved.Config.Server.Listen)
	}
	if len(resolved.Config.Sources) != 1 || resolved.Config.Sources[0].Config.PollIntervalMS != 250 {
		t.Fatalf("unexpected sources: %+v", resolved.Config.Sources)
	}
}

func TestPrecedenceFileEnvCLI(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
server:
  listen: "127.0.0.1:18080"
schema:
  path: "./from-file/events.yaml"
`)
	t.Setenv("SESHAT_LISTEN", "127.0.0.1:18081")
	t.Setenv("SESHAT_SCHEMA_PATH", "./from-env/events.yaml")
	resolved, err := LoadWithOverrides(Overrides{ConfigPath: path, Listen: "127.0.0.1:18082", SchemaPath: "./from-cli/events.yaml"})
	if err != nil {
		t.Fatal(err)
	}
	if resolved.Config.Server.Listen != "127.0.0.1:18082" {
		t.Fatalf("CLI listen should win, got %s", resolved.Config.Server.Listen)
	}
	if resolved.Config.Schema.Path != "./from-cli/events.yaml" {
		t.Fatalf("CLI schema should win, got %s", resolved.Config.Schema.Path)
	}
}

func TestInvalidYAMLFails(t *testing.T) {
	path := writeConfig(t, "version: [")
	if _, err := LoadWithOverrides(Overrides{ConfigPath: path}); err == nil {
		t.Fatal("expected invalid YAML to fail")
	}
}

func TestUnsupportedVersionFails(t *testing.T) {
	path := writeConfig(t, `version: "seshat.io/v9"`)
	expectConfigError(t, path, "unsupported config version")
}

func TestDuplicateSourceNamesFail(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
sources:
  - name: "dup"
    type: "file_tail"
    config:
      path: "./tmp/a.log"
      poll_interval_ms: 250
  - name: "dup"
    type: "file_tail"
    config:
      path: "./tmp/b.log"
      poll_interval_ms: 250
`)
	expectConfigError(t, path, "duplicate source name")
}

func TestInvalidSourceTypeFails(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
sources:
  - name: "docker"
    type: "docker_logs"
    config:
      path: "./tmp/app.log"
`)
	expectConfigError(t, path, "only file_tail sources")
}

func TestInvalidFileTailConfigFails(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
sources:
  - name: "bad"
    type: "file_tail"
    config:
      start_at: "middle"
      poll_interval_ms: 1
`)
	expectConfigError(t, path, "file_tail path is required")
}

func TestLiteralSecretRejected(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
security:
  ingest_token: "actual-secret"
`)
	expectConfigError(t, path, "do not store secret literal")
}

func TestEnvSecretReferenceAccepted(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
`)
	t.Setenv("SESHAT_INGEST_TOKEN", "test-token")
	if _, err := LoadWithOverrides(Overrides{ConfigPath: path}); err != nil {
		t.Fatal(err)
	}
}

func TestEnabledTokenMissingEnvFails(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
`)
	expectConfigError(t, path, "enabled ingest token env var is not set")
}

func TestUnsupportedUIModeFails(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
security:
  ui:
    mode: "super_admin"
`)
	expectConfigError(t, path, "must be local_dev, read_only, or admin")
}

func TestInvalidCORSConfigFails(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
server:
  cors:
    enabled: true
    allowed_origins:
      - "ftp://example.com"
`)
	expectConfigError(t, path, "origin scheme must be http or https")
}

func TestAdminWithoutTokenFailsStartupOffLoopback(t *testing.T) {
	path := writeConfig(t, `
security:
  ui:
    mode: admin
`)
	for _, listen := range []string{"0.0.0.0:8080", ":8080", "[::]:8080"} {
		_, err := LoadWithOverrides(Overrides{ConfigPath: path, Listen: listen})
		if err == nil || !strings.Contains(err.Error(), "requires ingest token") {
			t.Errorf("expected startup rejection for %s, got %v", listen, err)
		}
	}
	if _, err := LoadWithOverrides(Overrides{ConfigPath: path, Listen: "127.0.0.1:8080"}); err != nil {
		t.Fatal(err)
	}
}

func TestAdminNonLoopbackWithoutTokenDoctorError(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Server.Listen = "0.0.0.0:8080"
	cfg.Security.UI.Mode = UIModeAdmin
	cfg.Security.IngestToken.Enabled = false
	Normalize(&cfg)
	checks := Doctor(cfg, ConfigSource{Loaded: true, Explicit: true, Path: "test"})
	if !hasDoctorCheck(checks, DoctorError, "admin_without_token_non_loopback") {
		t.Fatalf("expected admin non-loopback doctor error, got %+v", checks)
	}
}

func TestWildcardCORSDoctorWarns(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Server.CORS.Enabled = true
	cfg.Server.CORS.AllowedOrigins = []string{"*"}
	Normalize(&cfg)
	checks := Doctor(cfg, ConfigSource{Loaded: true, Explicit: true, Path: "test"})
	if !hasDoctorCheck(checks, DoctorWarn, "cors_wildcard") {
		t.Fatalf("expected wildcard CORS warning, got %+v", checks)
	}
}

func TestForbiddenMetricsLabelRejected(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
metrics:
  allowed_labels:
    - event_type
    - user_id
`)
	expectConfigError(t, path, "user_id")
}

func TestPrintResolvedHidesSecretValue(t *testing.T) {
	path := writeConfig(t, `
version: "seshat.io/v1alpha1"
security:
  ingest_token:
    enabled: true
    env: "SESHAT_INGEST_TOKEN"
`)
	t.Setenv("SESHAT_INGEST_TOKEN", "super-secret-value")
	resolved, err := LoadWithOverrides(Overrides{ConfigPath: path})
	if err != nil {
		t.Fatal(err)
	}
	out, err := PrintResolved(resolved)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out, "super-secret-value") {
		t.Fatalf("print leaked secret: %s", out)
	}
	if !strings.Contains(out, "[set]") {
		t.Fatalf("expected resolved secret state, got: %s", out)
	}
}

func writeConfig(t *testing.T, body string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "seshat.yaml")
	if err := os.WriteFile(path, []byte(strings.TrimSpace(body)+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

func expectConfigError(t *testing.T, path string, want string) {
	t.Helper()
	_, err := LoadWithOverrides(Overrides{ConfigPath: path})
	if err == nil {
		t.Fatalf("expected config error containing %q", want)
	}
	if !strings.Contains(err.Error(), want) {
		t.Fatalf("expected error containing %q, got %s", want, err.Error())
	}
}

func hasDoctorCheck(checks []DoctorCheck, level DoctorLevel, code string) bool {
	for _, check := range checks {
		if check.Level == level && check.Code == code {
			return true
		}
	}
	return false
}

func TestRejectUnsupportedRedaction(t *testing.T) {
	for _, policy := range []RedactionConfig{{Enabled: false}, {Enabled: true, FailOnLeak: true}, {Enabled: true, Fields: []string{"unsupported"}}} {
		cfg := DefaultConfig()
		cfg.Redaction = policy
		if len(Validate(cfg)) == 0 || Doctor(cfg, ConfigSource{})[0].Level != DoctorError {
			t.Fatal("ignored redaction policy")
		}
	}
}
