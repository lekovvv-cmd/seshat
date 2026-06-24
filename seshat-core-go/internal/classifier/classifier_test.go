package classifier

import (
	"testing"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func testSchema(t *testing.T) schema.EventSchema {
	t.Helper()
	loaded, err := schema.LoadSchemaFromFile("examples/events.yaml")
	if err != nil {
		t.Fatal(err)
	}
	return loaded.Schema
}

func TestPatternMatchPaymentProviderTimeout(t *testing.T) {
	result := Classify("[billing] ERROR payment failed: provider timeout for order_id=928312", "", testSchema(t)).Result
	if result.EventType != "PAYMENT_PROVIDER_TIMEOUT" {
		t.Fatalf("expected PAYMENT_PROVIDER_TIMEOUT, got %s", result.EventType)
	}
	if result.Diagnostic == nil || result.Diagnostic.Strategy != "pattern" || result.Diagnostic.MatchedPattern == "" {
		t.Fatalf("expected pattern diagnostic, got %+v", result.Diagnostic)
	}
}

func TestUnknownFallback(t *testing.T) {
	result := Classify("[worker] INFO nightly job completed successfully", "", testSchema(t)).Result
	if result.EventType != "UNKNOWN" {
		t.Fatalf("expected UNKNOWN, got %s", result.EventType)
	}
	if result.Diagnostic == nil || result.Diagnostic.Strategy != "fallback_unknown" || len(result.Diagnostic.UnknownReasons) == 0 {
		t.Fatalf("expected UNKNOWN diagnostic, got %+v", result.Diagnostic)
	}
}

func TestHTTPStatusCodeMatch(t *testing.T) {
	result := Classify("[api] ERROR HTTP/1.1 500 while proxying request", "", testSchema(t)).Result
	if result.EventType != "HTTP_5XX" {
		t.Fatalf("expected HTTP_5XX, got %s", result.EventType)
	}
	if result.MatchedBy != MatchedByStatus {
		t.Fatalf("expected status_code match, got %s", result.MatchedBy)
	}
}
