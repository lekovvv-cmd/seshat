package classifier

import (
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
	"testing"
)

func TestTypedFields(t *testing.T) {
	for _, line := range []string{
		`duration=1.5s status_code=201 event_time=2026-01-02T03:04:05+05:00`,
		`{"duration_ms":1500,"status":201,"timestamp":"2026-01-01T22:04:05Z"}`,
		`latency=1500ms HTTP/1.1 201 timestamp=2026-01-01T22:04:05Z`,
	} {
		f := extractFields(redaction.Redact(line).Sanitized)
		if f.DurationMS == nil || *f.DurationMS != 1500 || f.HTTPStatus == nil || *f.HTTPStatus != 201 || f.EventTime != "2026-01-01T22:04:05Z" || len(f.ParseErrors) > 0 {
			t.Fatal(line, f)
		}
	}
	f := extractFields("duration=-1s status=600 timestamp=2026-01-01T22:04:05")
	if len(f.ParseErrors) != 3 || f.DurationMS != nil || f.HTTPStatus != nil || f.EventTime != "" {
		t.Fatal(f)
	}
	if len(extractFields("normal").ParseErrors) > 0 {
		t.Fatal("missing values")
	}
	if extractFields(redaction.Redact(`password="duration=20ms status=201"`).Sanitized).DurationMS != nil {
		t.Fatal("extracted a secret")
	}
}
