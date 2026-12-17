package redaction

import (
	"strings"
	"testing"
)

func TestQuotedFields(t *testing.T) {
	input := `{"password": "two words", "access_token":"one\"two", "user_id":"short", "message":"retry"}`
	got := Redact(input)
	want := `{"password": "[REDACTED_SECRET]", "access_token":"[REDACTED_TOKEN]", "user_id":"[REDACTED_ID]", "message":"retry"}`
	if got.Sanitized != want || got.Counts != (Counts{Secret: 1, Token: 1, ID: 1}) {
		t.Fatalf("unexpected redaction: %+v", got)
	}
	numeric := Redact(`{"user_id":42,"secret":"two words","ok":true}`)
	if numeric.Sanitized != `{"user_id":"[REDACTED_ID]","secret":"[REDACTED_SECRET]","ok":true}` {
		t.Fatalf("unexpected numeric redaction: %s", numeric.Sanitized)
	}
	for _, line := range []string{
		`password = 'demo value' api_key="demo value"`,
		`refresh_token: "truncated demo`,
		`TOKEN = "demo value\`,
		`token=demo&secret=demo`,
		`password=foo'demo`,
	} {
		if got := Redact(line); strings.Contains(got.Sanitized, "demo") {
			t.Errorf("unmasked field: %q", got.Sanitized)
		}
	}
}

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

func TestUntrustedFormats(t *testing.T) {
	for _, line := range []string{"password=\"qa-secret\nqa-secret\"", "{\"object\":{\"token\":[\"qa-secret\",\"qa-secret\"]}}", "token=\xffqa-secret", "{\"pass\\u0077ord\":\"qa-secret\"}"} {
		if strings.Contains(Redact(line).Sanitized, "qa-secret") {
			t.Error("secret leaked")
		}
	}
	for _, address := range []string{"2001:db8:0:1::1", "::1", "::ffff:192.0.2.128", "fe80::ace"} {
		got := Redact("remote=[" + address + "]:443")
		if got.Sanitized != "remote=[[REDACTED_IP]]:443" || got.Counts.IP != 1 {
			t.Error(got)
		}
	}
}

func TestSanitizedReplay(t *testing.T) {
	once := Redact("[worker] retry token=sample password=sample user_id=sample")
	if again := Redact(once.Sanitized); again.Sanitized != once.Sanitized {
		t.Fatal(again)
	}
}
