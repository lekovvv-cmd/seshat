package redaction

import "regexp"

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

var (
	emailPattern      = regexp.MustCompile(`(?i)\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b`)
	bearerPattern     = regexp.MustCompile(`(?i)\bBearer\s+[A-Za-z0-9._~+/=\-]+`)
	tokenPattern      = regexp.MustCompile(`(?i)\b(token)=([^\s&]+)`)
	secretPattern     = regexp.MustCompile(`(?i)\b(api_key|password|secret)=([^\s&]+)`)
	idPattern         = regexp.MustCompile(`(?i)\b(user_id|order_id|request_id|payment_id|refund_id|customer_id)=([^\s&]+)`)
	ipKeyPattern      = regexp.MustCompile(`(?i)\b(client_ip|source_ip|remote_ip|ip)=((?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d))\b`)
	ipPattern         = regexp.MustCompile(`\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b`)
	uuidPattern       = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b`)
	longNumberPattern = regexp.MustCompile(`\b\d{6,}\b`)
)

func Redact(input string) Result {
	counts := Counts{}
	sanitized := input

	sanitized = replaceAll(sanitized, emailPattern, "[REDACTED_EMAIL]", func([]string) { counts.Email++ })
	sanitized = replaceAll(sanitized, bearerPattern, "Bearer [REDACTED_TOKEN]", func([]string) { counts.Token++ })
	sanitized = replaceWithGroups(sanitized, tokenPattern, func(groups []string) string {
		counts.Token++
		return groups[1] + "=[REDACTED_TOKEN]"
	})
	sanitized = replaceWithGroups(sanitized, secretPattern, func(groups []string) string {
		counts.Secret++
		return groups[1] + "=[REDACTED_SECRET]"
	})
	sanitized = replaceWithGroups(sanitized, idPattern, func(groups []string) string {
		counts.ID++
		if uuidPattern.MatchString(groups[2]) {
			counts.UUID++
		}
		return groups[1] + "=[REDACTED_ID]"
	})
	sanitized = replaceWithGroups(sanitized, ipKeyPattern, func(groups []string) string {
		counts.IP++
		return groups[1] + "=[REDACTED_IP]"
	})
	sanitized = replaceAll(sanitized, ipPattern, "[REDACTED_IP]", func([]string) { counts.IP++ })
	sanitized = replaceAll(sanitized, uuidPattern, "[REDACTED_ID]", func([]string) { counts.UUID++ })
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
	output := ""
	last := 0
	for _, idx := range indexes {
		output += input[last:idx[0]]
		groups := []string{}
		for i := 0; i < len(idx); i += 2 {
			if idx[i] >= 0 {
				groups = append(groups, input[idx[i]:idx[i+1]])
			} else {
				groups = append(groups, "")
			}
		}
		output += replacer(groups)
		last = idx[1]
	}
	output += input[last:]
	return output
}
