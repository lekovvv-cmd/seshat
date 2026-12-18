package redaction

import (
	"net/netip"
	"regexp"
	"strings"
	"unicode/utf8"
)

type Counts struct {
	Email  int `json:"email"`
	Token  int `json:"token"`
	UUID   int `json:"uuid"`
	ID     int `json:"id"`
	IP     int `json:"ip"`
	Secret int `json:"secret"`
}

type Result struct {
	Sanitized string `json:"sanitized"`
	Counts    Counts `json:"counts"`
}

const (
	fieldKeys   = `token|access_token|refresh_token|api_key|password|secret|user_id|order_id|request_id|payment_id|refund_id|customer_id`
	quotedValue = `"(?:\\.|[^"\\])*(?:"|\\?$)|'(?:\\.|[^'\\])*(?:'|\\?$)`
)

var (
	ipv6Pattern    = regexp.MustCompile("[a-fA-F0-9:.]*:[a-fA-F0-9:.]*:[a-fA-F0-9:.]*")
	compoundSecret = regexp.MustCompile("(?i)[\"']?\\b(" + fieldKeys + ")[\"']?\\s*[:=]\\s*[\\[{]")
	emailPattern   = regexp.MustCompile(`(?i)\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b`)
	bearerPattern  = regexp.MustCompile(`(?i)\bBearer\s+[A-Za-z0-9._~+/=\-]+`)
	// Match a complete quoted value, including spaces and escaped quotes. An
	// unfinished quoted field is masked to the end of the line.
	jsonFieldPattern  = regexp.MustCompile(`(?i)(["'](` + fieldKeys + `)["']\s*:\s*)(` + quotedValue + `|[^\s,}\]]+)`)
	fieldPattern      = regexp.MustCompile(`(?i)(\b(` + fieldKeys + `)\s*[:=]\s*)(` + quotedValue + `|[^\s&"'][^\s&]*)`)
	ipKeyPattern      = regexp.MustCompile(`(?i)\b(client_ip|source_ip|remote_ip|ip)=((?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d))\b`)
	ipPattern         = regexp.MustCompile(`\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b`)
	uuidPattern       = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b`)
	longNumberPattern = regexp.MustCompile(`\b\d{6,}\b`)
)

var maskedValue = regexp.MustCompile("\\[REDACTED_(TOKEN|SECRET|ID|IP|EMAIL)\\]")

func compoundValue(input string) bool {
	if !strings.ContainsAny(input, "[{") {
		return false
	}
	if strings.Contains(input, "[REDACTED_") {
		input = maskedValue.ReplaceAllString(input, "masked")
	}
	return compoundSecret.MatchString(input)
}

func Redact(input string) Result {
	// A compound value can span many tokens. Fail closed instead of masking its first token.
	if !utf8.ValidString(input) || compoundValue(input) || (strings.Contains(input, "\\u") && strings.Contains(input, ":")) {
		return Result{Sanitized: "[REDACTED_SECRET]", Counts: Counts{Secret: 1}}
	}
	counts := Counts{}
	sanitized := input

	// Skip a scan only when a required literal of its regexp is absent.
	// Inspect the current value because earlier replacements can change it.
	if strings.Contains(sanitized, "@") {
		sanitized = replaceAll(sanitized, emailPattern, "[REDACTED_EMAIL]", func([]string) { counts.Email++ })
	}
	sanitized = replaceAll(sanitized, bearerPattern, "Bearer [REDACTED_TOKEN]", func([]string) { counts.Token++ })
	maskField := func(groups []string) string {
		prefix, key, value := groups[1], strings.ToLower(groups[2]), groups[3]
		var marker string
		switch key {
		case "token", "access_token", "refresh_token":
			counts.Token++
			marker = "[REDACTED_TOKEN]"
		case "api_key", "password", "secret":
			counts.Secret++
			marker = "[REDACTED_SECRET]"
		default:
			counts.ID++
			if strings.Contains(value, "-") && uuidPattern.MatchString(value) {
				counts.UUID++
			}
			marker = "[REDACTED_ID]"
		}
		if value[0] == '"' || value[0] == '\'' {
			return prefix + value[:1] + marker + value[:1]
		}
		if prefix[0] == '"' || prefix[0] == '\'' {
			return prefix + prefix[:1] + marker + prefix[:1]
		}
		return prefix + marker
	}
	if strings.Contains(sanitized, ":") {
		sanitized = replaceWithGroups(sanitized, jsonFieldPattern, maskField)
	}
	if strings.ContainsAny(sanitized, ":=") {
		sanitized = replaceWithGroups(sanitized, fieldPattern, maskField)
	}
	if strings.Count(sanitized, ":") >= 2 {
		sanitized = ipv6Pattern.ReplaceAllStringFunc(sanitized, func(value string) string {
			addr := strings.TrimRight(value, ".")
			if ip, err := netip.ParseAddr(addr); err == nil && ip.Is6() {
				counts.IP++
				return "[REDACTED_IP]" + value[len(addr):]
			}
			return value
		})
	}
	if strings.Contains(sanitized, ".") {
		sanitized = replaceWithGroups(sanitized, ipKeyPattern, func(groups []string) string {
			counts.IP++
			return groups[1] + "=[REDACTED_IP]"
		})
		sanitized = replaceAll(sanitized, ipPattern, "[REDACTED_IP]", func([]string) { counts.IP++ })
	}
	if strings.Contains(sanitized, "-") {
		sanitized = replaceAll(sanitized, uuidPattern, "[REDACTED_ID]", func([]string) { counts.UUID++ })
	}
	sanitized = replaceAll(sanitized, longNumberPattern, "[REDACTED_ID]", func([]string) { counts.ID++ })

	return Result{Sanitized: sanitized, Counts: counts}
}

func Merge(left Counts, right Counts) Counts {
	return Counts{
		Email:  left.Email + right.Email,
		Token:  left.Token + right.Token,
		UUID:   left.UUID + right.UUID,
		ID:     left.ID + right.ID,
		IP:     left.IP + right.IP,
		Secret: left.Secret + right.Secret,
	}
}

func replaceAll(input string, pattern *regexp.Regexp, replacement string, onMatch func([]string)) string {
	return pattern.ReplaceAllStringFunc(input, func(match string) string {
		onMatch([]string{match})
		return replacement
	})
}

func replaceWithGroups(input string, pattern *regexp.Regexp, replacer func([]string) string) string {
	indexes := pattern.FindAllStringSubmatchIndex(input, -1)
	if len(indexes) == 0 {
		return input
	}
	var output strings.Builder
	output.Grow(len(input))
	last := 0
	groups := make([]string, len(indexes[0])/2)
	for _, idx := range indexes {
		output.WriteString(input[last:idx[0]])
		for i := 0; i < len(idx); i += 2 {
			if idx[i] >= 0 {
				groups[i/2] = input[idx[i]:idx[i+1]]
			} else {
				groups[i/2] = ""
			}
		}
		output.WriteString(replacer(groups))
		last = idx[1]
	}
	output.WriteString(input[last:])
	return output.String()
}
