# Schema

Seshat classifies logs against a strict YAML event schema.

## Format

```yaml
version: "0.1.0"

events:
  - name: DB_TIMEOUT
    description: Database timeout or connection timeout
    severity: high
    component: database
    patterns:
      - "database timeout"
      - "db timeout"
    keywords:
      - "database"
      - "db"
      - "timeout"

  - name: UNKNOWN
    description: Log line could not be classified
    severity: unknown
    component: unknown
    patterns: []
    keywords: []
```

## Event Fields

- `name`: uppercase snake case event type.
- `description`: human-readable event description.
- `severity`: `low`, `medium`, `high`, `critical`, or `unknown`.
- `component`: low-cardinality component name.
- `patterns`: deterministic substring patterns.
- `keywords`: deterministic keyword scoring inputs.

## UNKNOWN Requirement

`UNKNOWN` is mandatory.

If Seshat cannot confidently classify a line, it returns `UNKNOWN` instead of guessing.

`UNKNOWN` must use:

```yaml
severity: unknown
component: unknown
```

## Patterns

Patterns are normalized and matched as substrings against sanitized log lines. A pattern match returns high confidence.

## Keywords

Keywords provide deterministic fallback scoring. More matched keywords increase confidence, but the classifier still falls back to `UNKNOWN` if the score is below threshold.

## Validation

Validation rejects:

- missing `version`;
- empty `events`;
- missing `UNKNOWN`;
- duplicate event names;
- lowercase event names;
- invalid severity;
- non-UNKNOWN events without patterns or keywords;
- invalid `UNKNOWN` severity/component.

## CLI Validation

```bash
npm run cli -- schema validate examples/events.yaml
npm run cli -- schema validate examples/packs/payment/events.yaml
npm run cli -- schema validate examples/packs/auth/events.yaml
npm run cli -- schema validate examples/packs/api-gateway/events.yaml
```

Valid output:

```txt
Schema valid
Version: 0.1.0
Events: 7
UNKNOWN: present
```

Invalid schemas return non-zero exit status.

## UI Import And Export

Open the `Schema` page in Seshat Console.

Use:

- `Download schema` to export the current runtime YAML as `seshat-events.yaml`;
- `Import YAML` to load a `.yaml` or `.yml` file into the editor;
- `Validate & Apply Schema` to update the runtime schema.

Importing a file does not apply it automatically. The user must validate and apply it explicitly.
