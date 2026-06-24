# Regression Testing

Regression fixtures verify deterministic classification behavior across known log examples.

Fixture files live in:

```txt
fixtures/
```

Run all main fixtures:

```bash
cd seshat-core-go
go run ./cmd/seshat test ../fixtures/payment.basic.yaml ../fixtures/auth.basic.yaml ../fixtures/api-gateway.basic.yaml
```

Run one fixture:

```bash
cd seshat-core-go
go run ./cmd/seshat test ../fixtures/payment.basic.yaml
```

The release checklist requires fixture runs to pass before shipping.
