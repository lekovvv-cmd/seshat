# Diagnostics

Classification results include diagnostics that explain how the runtime selected an event.

Diagnostics explain why a sanitized log line matched an event or why it fell back to `UNKNOWN`.

## Where diagnostics appear

- `POST /api/classify`
- `POST /api/ingest` returned results
- recent events returned by `GET /api/events`
- `Schema / Rule Debugger`
- `Sources / Manual import` result table
- `Events` page diagnostics drawer

## Diagnostic fields

Each classification result may include:

- `decision`: `matched` or `unknown`;
- `strategy`: `pattern`, `status_code`, `keyword_score`, or `fallback_unknown`;
- `matchedEventType`;
- `matchedPattern`;
- `matchedKeywords`;
- `statusCode`;
- `confidence`;
- `threshold`;
- `candidateScores`;
- `unknownReasons`;
- `redactions`.

Candidate scores are deterministic summaries of schema rules. They do not create new event types.

## Why this is deterministic

Diagnostics are derived from the same local classifier that produces the event:

```txt
redaction -> normalization -> pattern check -> HTTP 5xx check -> keyword scoring -> UNKNOWN fallback
```

No randomness, LLM, network request, external AI API, embedding model, or database is used.

## Sensitive data policy

Diagnostics must not include raw sensitive values.

Allowed diagnostic content:

- schema event names;
- schema patterns;
- schema keywords;
- confidence values;
- low-cardinality redaction field types and counts;
- sanitized previews.

Forbidden diagnostic content:

- raw tokens;
- raw emails;
- raw IP addresses;
- raw user IDs;
- raw order IDs;
- raw request IDs;
- raw payment IDs;
- raw customer IDs;
- raw log text containing sensitive values.

## Example

```bash
curl -X POST http://localhost:8080/api/classify \
  -H "Content-Type: application/json" \
  -d '{"service":"billing","logLine":"ERROR payment failed: provider timeout for order_id=928312"}'
```

The response contains the classified result plus `diagnostic`, including the strategy and matched signals.
