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
    examples:
      positive:
        - "[api] ERROR database timeout while loading order_id=928312"
      negative:
        - "[api] INFO database connection healthy"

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
- `examples`: optional positive and negative examples for coverage checks.

The `examples` block is backwards-compatible. Existing valid schemas without examples still validate.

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

## CLI Lint

```bash
npm run cli -- schema lint examples/events.yaml
```

Lint reports `error`, `warning`, and `info` issues.

Errors fail the command. Warnings and info do not.

Lint checks include missing `UNKNOWN`, duplicate event names, invalid severity, invalid event name format, empty non-`UNKNOWN` rules, duplicate exact patterns, broad patterns, generic keywords, missing examples, and weak one-signal rules.

## CLI Coverage

```bash
npm run cli -- schema coverage examples/events.yaml
```

Coverage uses the real deterministic classifier.

Positive examples must classify as their event. Negative examples must not classify as their event. `UNKNOWN` can have positive examples that classify as `UNKNOWN`; negative examples for `UNKNOWN` are optional.

## UI Import And Export

Open the `Schema` page in Seshat Console.

Use:

- `Download schema` to export the current runtime YAML as `seshat-events.yaml`;
- `Import YAML` to load a `.yaml` or `.yml` file into the editor;
- `Validate & Apply Schema` to update the runtime schema.

Importing a file does not apply it automatically. The user must validate and apply it explicitly.

Use `Schema Quality` to review lint issues, example coverage, and current runtime `UNKNOWN` ratio after applying a schema.

## Related Docs

- `docs/diagnostics.md`
- `docs/schema-quality.md`
- `docs/regression-testing.md`
- `docs/unknown-analysis.md`
