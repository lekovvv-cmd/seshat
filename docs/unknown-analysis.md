# UNKNOWN Analysis

Seshat v0.4 adds deterministic analysis for logs that classify as `UNKNOWN`.

UNKNOWN analysis is a local review aid. It does not generate AI suggestions and does not create schema events automatically.

## CLI

```bash
npm run cli -- unknowns examples/logs.txt --schema examples/events.yaml
```

Output includes:

- total log count;
- `UNKNOWN` count;
- `UNKNOWN` ratio;
- top normalized `UNKNOWN` patterns;
- deterministic review hints.

## How grouping works

UNKNOWN analysis:

1. redacts the log line first;
2. classifies the sanitized line with the selected schema;
3. keeps only `UNKNOWN` results;
4. removes common service prefixes;
5. normalizes volatile values and placeholders;
6. groups repeated sanitized forms.

## Sensitive data policy

Raw sensitive values are not printed.

The analysis output uses sanitized previews and normalized patterns.

## What to do with results

Review top patterns manually.

If a repeated `UNKNOWN` group represents an operational signal, add or adjust a deterministic schema event, then run:

```bash
npm run cli -- schema lint examples/events.yaml
npm run cli -- schema coverage examples/events.yaml
npm run cli -- test fixtures/payment.basic.yaml fixtures/auth.basic.yaml fixtures/api-gateway.basic.yaml
```

## What UNKNOWN analysis does not do

- No LLM calls.
- No OpenAI or external AI APIs.
- No automatic event type generation.
- No embeddings or vector search.
- No database persistence.
- No Loki or OpenTelemetry integration.
