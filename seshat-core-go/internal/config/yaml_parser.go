package runtimeconfig

import (
	"fmt"
	"strconv"
	"strings"
)

func parseRuntimeConfigYAML(raw string, cfg *RuntimeConfig) error {
	section := ""
	subsection := ""
	listTarget := ""
	var currentSource *SourceConfig

	for lineNumber, rawLine := range strings.Split(raw, "\n") {
		line := stripComment(strings.TrimRight(rawLine, "\r"))
		if strings.TrimSpace(line) == "" {
			continue
		}
		indent := countIndent(line)
		trimmed := strings.TrimSpace(line)

		if indent == 0 {
			currentSource = nil
			subsection = ""
			listTarget = ""
			key, value, hasValue, err := parseKeyValue(trimmed)
			if err != nil {
				return lineError(lineNumber, err)
			}
			switch key {
			case "version":
				if !hasValue {
					return lineError(lineNumber, fmt.Errorf("version requires a value"))
				}
				cfg.Version = cleanValue(value)
				section = ""
			case "server", "schema", "sources", "redaction", "metrics", "storage", "security", "limits", "integrations":
				section = key
			default:
				return lineError(lineNumber, fmt.Errorf("unsupported top-level field %q", key))
			}
			continue
		}

		if strings.HasPrefix(trimmed, "- ") {
			if section == "sources" && strings.Contains(strings.TrimSpace(strings.TrimPrefix(trimmed, "- ")), ":") {
				subsection = ""
				listTarget = ""
			}
			if err := applyListItem(cfg, &currentSource, listTarget, strings.TrimSpace(strings.TrimPrefix(trimmed, "- "))); err != nil {
				return lineError(lineNumber, err)
			}
			continue
		}

		key, value, hasValue, err := parseKeyValue(trimmed)
		if err != nil {
			return lineError(lineNumber, err)
		}
		if !hasValue {
			subsection = key
			listTarget = listTargetFor(section, subsection)
			if listTarget != "" {
				resetListTarget(cfg, listTarget)
			}
			continue
		}
		if indent == 2 && (section == "security" || section == "storage") {
			subsection = ""
			listTarget = ""
		}
		if err := applyScalar(cfg, currentSource, section, subsection, key, cleanValue(value)); err != nil {
			return lineError(lineNumber, err)
		}
	}
	return nil
}

func applyScalar(cfg *RuntimeConfig, currentSource *SourceConfig, section string, subsection string, key string, value string) error {
	switch section {
	case "server":
		switch subsection {
		case "":
			switch key {
			case "listen":
				cfg.Server.Listen = value
			case "ui_enabled":
				parsed, err := parseBool(value)
				if err != nil {
					return err
				}
				cfg.Server.UIEnabled = parsed
			default:
				return fmt.Errorf("unsupported server field %q", key)
			}
		case "cors":
			switch key {
			case "enabled":
				parsed, err := parseBool(value)
				if err != nil {
					return err
				}
				cfg.Server.CORS.Enabled = parsed
			default:
				return fmt.Errorf("unsupported server.cors field %q", key)
			}
		default:
			return fmt.Errorf("unsupported server section %q", subsection)
		}
	case "schema":
		switch subsection {
		case "":
			if key != "path" {
				return fmt.Errorf("unsupported schema field %q", key)
			}
			cfg.Schema.Path = value
		case "reload":
			parsed, err := parseBool(value)
			if err != nil {
				return err
			}
			switch key {
			case "enabled":
				cfg.Schema.Reload.Enabled = parsed
			case "validate_before_apply":
				cfg.Schema.Reload.ValidateBeforeApply = parsed
			default:
				return fmt.Errorf("unsupported schema.reload field %q", key)
			}
		default:
			return fmt.Errorf("unsupported schema section %q", subsection)
		}
	case "sources":
		if currentSource == nil {
			return fmt.Errorf("source field %q appears before source item", key)
		}
		if subsection == "config" {
			switch key {
			case "path":
				currentSource.Config.Path = value
			case "start_at":
				currentSource.Config.StartAt = value
			case "poll_interval_ms":
				parsed, err := parseInt(value)
				if err != nil {
					return err
				}
				currentSource.Config.PollIntervalMS = parsed
			default:
				return fmt.Errorf("unsupported source config field %q", key)
			}
			return nil
		}
		switch key {
		case "name":
			currentSource.Name = value
		case "type":
			currentSource.Type = value
		case "service":
			currentSource.Service = value
		case "enabled":
			parsed, err := parseBool(value)
			if err != nil {
				return err
			}
			currentSource.Enabled = parsed
		default:
			return fmt.Errorf("unsupported source field %q", key)
		}
	case "redaction":
		switch key {
		case "enabled":
			parsed, err := parseBool(value)
			if err != nil {
				return err
			}
			cfg.Redaction.Enabled = parsed
		case "fail_on_leak":
			parsed, err := parseBool(value)
			if err != nil {
				return err
			}
			cfg.Redaction.FailOnLeak = parsed
		default:
			return fmt.Errorf("unsupported redaction field %q", key)
		}
	case "metrics":
		switch key {
		case "enabled":
			parsed, err := parseBool(value)
			if err != nil {
				return err
			}
			cfg.Metrics.Enabled = parsed
		case "path":
			cfg.Metrics.Path = value
		case "prefix":
			cfg.Metrics.Prefix = value
		default:
			return fmt.Errorf("unsupported metrics field %q", key)
		}
	case "storage":
		if subsection == "retention" {
			if key != "semantic_events" {
				return fmt.Errorf("unsupported storage.retention field %q", key)
			}
			parsed, err := parseInt(value)
			if err != nil {
				return err
			}
			cfg.Storage.Retention.SemanticEvents = parsed
			return nil
		}
		if key == "checkpoint_path" {
			cfg.Storage.CheckpointPath = value
			return nil
		}
		if key != "mode" {
			return fmt.Errorf("unsupported storage field %q", key)
		}
		cfg.Storage.Mode = value
	case "security":
		switch subsection {
		case "":
			if key != "disable_demo" {
				return fmt.Errorf("unsupported security field %q", key)
			}
			parsed, err := parseBool(value)
			if err != nil {
				return err
			}
			cfg.Security.DisableDemo = parsed
		case "ingest_token":
			switch key {
			case "enabled":
				parsed, err := parseBool(value)
				if err != nil {
					return err
				}
				cfg.Security.IngestToken.Enabled = parsed
			case "env":
				cfg.Security.IngestToken.Env = value
			default:
				return fmt.Errorf("unsupported security.ingest_token field %q", key)
			}
		case "ui":
			if key != "mode" {
				return fmt.Errorf("unsupported security.ui field %q", key)
			}
			cfg.Security.UI.Mode = value
		default:
			return fmt.Errorf("unsupported security section %q", subsection)
		}
	case "limits":
		parsed, err := parseInt(value)
		if err != nil {
			return err
		}
		switch key {
		case "max_line_bytes":
			cfg.Limits.MaxLineBytes = parsed
		case "max_batch_lines":
			cfg.Limits.MaxBatchLines = parsed
		case "max_request_bytes":
			cfg.Limits.MaxRequestBytes = parsed
		case "source_poll_interval_min_ms":
			cfg.Limits.SourcePollIntervalMinMS = parsed
		case "source_poll_interval_max_ms":
			cfg.Limits.SourcePollIntervalMaxMS = parsed
		default:
			return fmt.Errorf("unsupported limits field %q", key)
		}
	case "integrations":
		return applyIntegrationScalar(cfg, subsection, key, value)
	default:
		return fmt.Errorf("field %q is outside a supported section", key)
	}
	return nil
}

func applyIntegrationScalar(cfg *RuntimeConfig, subsection string, key string, value string) error {
	if subsection == "" {
		return fmt.Errorf("integration field %q requires an integration section", key)
	}
	switch key {
	case "enabled":
		parsed, err := parseBool(value)
		if err != nil {
			return err
		}
		switch subsection {
		case "prometheus":
			cfg.Integrations.Prometheus.Enabled = parsed
		case "grafana":
			cfg.Integrations.Grafana.Enabled = parsed
		case "lab":
			cfg.Integrations.Lab.Enabled = parsed
		default:
			return fmt.Errorf("unsupported integration %q", subsection)
		}
	case "url":
		switch subsection {
		case "grafana":
			cfg.Integrations.Grafana.URL = value
		case "lab":
			cfg.Integrations.Lab.URL = value
		default:
			return fmt.Errorf("integration %q does not support url", subsection)
		}
	default:
		return fmt.Errorf("unsupported integrations.%s field %q", subsection, key)
	}
	return nil
}

func applyListItem(cfg *RuntimeConfig, currentSource **SourceConfig, target string, item string) error {
	if strings.Contains(item, ":") && target == "" {
		key, value, hasValue, err := parseKeyValue(item)
		if err != nil {
			return err
		}
		source := SourceConfig{}
		cfg.Sources = append(cfg.Sources, source)
		*currentSource = &cfg.Sources[len(cfg.Sources)-1]
		if hasValue {
			return applyScalar(cfg, *currentSource, "sources", "", key, cleanValue(value))
		}
		return nil
	}
	value := cleanValue(item)
	switch target {
	case "security.file_roots":
		cfg.Security.FileRoots = append(cfg.Security.FileRoots, value)
	case "server.cors.allowed_origins":
		cfg.Server.CORS.AllowedOrigins = append(cfg.Server.CORS.AllowedOrigins, value)
	case "redaction.fields":
		cfg.Redaction.Fields = append(cfg.Redaction.Fields, value)
	case "metrics.allowed_labels":
		cfg.Metrics.AllowedLabels = append(cfg.Metrics.AllowedLabels, value)
	case "metrics.forbidden_labels":
		cfg.Metrics.ForbiddenLabels = append(cfg.Metrics.ForbiddenLabels, value)
	default:
		return fmt.Errorf("list item is not supported here")
	}
	return nil
}

func listTargetFor(section string, subsection string) string {
	switch section + "." + subsection {
	case "security.file_roots":
		return "security.file_roots"
	case "server.allowed_origins", "server.cors.allowed_origins":
		return "server.cors.allowed_origins"
	case "redaction.fields":
		return "redaction.fields"
	case "metrics.allowed_labels":
		return "metrics.allowed_labels"
	case "metrics.forbidden_labels":
		return "metrics.forbidden_labels"
	default:
		return ""
	}
}

func resetListTarget(cfg *RuntimeConfig, target string) {
	switch target {
	case "server.cors.allowed_origins":
		cfg.Server.CORS.AllowedOrigins = []string{}
	case "security.file_roots":
		cfg.Security.FileRoots = nil
	case "redaction.fields":
		cfg.Redaction.Fields = []string{}
	case "metrics.allowed_labels":
		cfg.Metrics.AllowedLabels = []string{}
	case "metrics.forbidden_labels":
		cfg.Metrics.ForbiddenLabels = []string{}
	}
}

func parseKeyValue(input string) (string, string, bool, error) {
	parts := strings.SplitN(input, ":", 2)
	if len(parts) == 0 || strings.TrimSpace(parts[0]) == "" {
		return "", "", false, fmt.Errorf("expected key")
	}
	key := strings.TrimSpace(parts[0])
	if len(parts) == 1 {
		return key, "", false, nil
	}
	value := strings.TrimSpace(parts[1])
	return key, value, value != "", nil
}

func parseBool(input string) (bool, error) {
	switch strings.ToLower(strings.TrimSpace(input)) {
	case "true":
		return true, nil
	case "false":
		return false, nil
	default:
		return false, fmt.Errorf("expected boolean, got %q", input)
	}
}

func parseInt(input string) (int, error) {
	value, err := strconv.Atoi(strings.TrimSpace(input))
	if err != nil {
		return 0, fmt.Errorf("expected integer, got %q", input)
	}
	return value, nil
}

func stripComment(input string) string {
	inSingle := false
	inDouble := false
	for index, ch := range input {
		switch ch {
		case '\'':
			if !inDouble {
				inSingle = !inSingle
			}
		case '"':
			if !inSingle {
				inDouble = !inDouble
			}
		case '#':
			if !inSingle && !inDouble {
				return input[:index]
			}
		}
	}
	return input
}

func countIndent(input string) int {
	count := 0
	for _, ch := range input {
		if ch != ' ' {
			break
		}
		count++
	}
	return count
}

func cleanValue(input string) string {
	value := strings.TrimSpace(input)
	if len(value) >= 2 {
		if (value[0] == '"' && value[len(value)-1] == '"') || (value[0] == '\'' && value[len(value)-1] == '\'') {
			value = value[1 : len(value)-1]
		}
	}
	return strings.ReplaceAll(value, `\"`, `"`)
}

func lineError(lineNumber int, err error) error {
	return fmt.Errorf("line %d: %w", lineNumber+1, err)
}
