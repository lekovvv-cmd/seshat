package classifier

import (
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

func BenchmarkClassify(b *testing.B) {
	events := testSchema(b)
	lines := []string{
		"[billing] ERROR payment failed: provider timeout for order_id=928312",
		"[api] ERROR HTTP/1.1 500 while proxying request",
		"[worker] INFO nightly job completed successfully",
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		Classify(lines[i%len(lines)], "", events)
	}
}

func testSchema(t testing.TB) schema.EventSchema {
	t.Helper()
	loaded, err := schema.LoadSchemaFromFile("examples/events.yaml")
	if err != nil {
		t.Fatal(err)
	}
	return loaded.Schema
}

func TestMatchOrderIndependentOfDiagnosticRanking(t *testing.T) {
	events := schema.EventSchema{}
	for _, name := range []string{"Z", "E", "D", "C", "B", "A"} {
		events.Events = append(events.Events, schema.EventDefinition{
			Name: name, Patterns: []string{"exact match"}, Keywords: []string{"cache", "timeout"},
		})
	}
	for _, line := range []string{"exact match", "cache timeout"} {
		result := Classify(line, "", events).Result
		scores := result.Diagnostic.CandidateScores
		if result.EventType != "Z" || len(scores) != 5 || scores[0].EventType != "A" || scores[4].EventType != "E" {
			t.Fatalf("unexpected result for %q: %+v", line, result)
		}
	}
}

func TestPreviewKeepsCompleteRunes(t *testing.T) {
	got := preview(strings.Repeat("ж", 100))
	if !utf8.ValidString(got) || len(got) > 160 || !strings.HasSuffix(got, "...") {
		t.Fatalf("invalid preview: %q", got)
	}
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

func TestAccessLogStatus(t *testing.T) {
	events := testSchema(t)
	for _, tc := range []struct {
		line string
		want int
	}{
		{`192.0.2.1 - - [17/Dec/2026:00:00:00 +0000] "GET /api/tasks/ HTTP/1.1" 502 157 "-" "probe" "-"`, 502},
		{`"POST /api/tasks/ HTTP/2.0" 201 123`, 201},
		{`"GET /?status=200 HTTP/1.1" 500 99`, 500},
		{`"GET /?status_code=503 HTTP/1.1" 404 99`, 404},
	} {
		got := Classify(tc.line, "taski", events).Result
		if got.HTTPStatus == nil || *got.HTTPStatus != tc.want || len(got.ParseErrors) != 0 {
			t.Errorf("%s: wrong fields %+v", tc.line, got.Fields)
		}
		if (tc.want >= 500) != (got.MatchedBy == MatchedByStatus) {
			t.Errorf("%s: unexpected strategy %s", tc.line, got.MatchedBy)
		}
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
