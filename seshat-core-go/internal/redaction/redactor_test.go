package redaction

import (
	"strings"
	"testing"
)

func TestRedactsSensitiveValues(t *testing.T) {
	result := Redact("email demo@example.com Bearer abc123 order_id=928312 user_id=771923 request_id=2ff6b9fe-14b1-4f2a-b278-b38f6c7e8a11 ip=203.0.113.42 password=qwerty")
	for _, leaked := range []string{"demo@example.com", "abc123", "928312", "771923", "2ff6b9fe", "203.0.113.42", "qwerty"} {
		if strings.Contains(result.Sanitized, leaked) {
			t.Fatalf("sanitized log leaked %q: %s", leaked, result.Sanitized)
		}
	}
	if result.Counts.Email != 1 || result.Counts.Token != 1 || result.Counts.ID < 2 || result.Counts.IP != 1 || result.Counts.Secret != 1 {
		t.Fatalf("unexpected redaction counts: %+v", result.Counts)
	}
}
