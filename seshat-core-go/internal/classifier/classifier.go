package classifier

import (
	"crypto/rand"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

type MatchedBy string

const (
	MatchedByPattern  MatchedBy = "pattern"
	MatchedByStatus   MatchedBy = "status_code"
	MatchedByKeywords MatchedBy = "keywords"
	MatchedByFallback MatchedBy = "fallback_unknown"
)

type CandidateScore struct {
	EventType       string   `json:"eventType"`
	Score           float64  `json:"score"`
	MatchedPatterns []string `json:"matchedPatterns"`
	MatchedKeywords []string `json:"matchedKeywords"`
	Reasons         []string `json:"reasons"`
}

type DiagnosticRedaction struct {
	FieldType string `json:"fieldType"`
	Count     int    `json:"count"`
}

type Diagnostic struct {
	Decision         string                `json:"decision"`
	Strategy         string                `json:"strategy"`
	MatchedEventType string                `json:"matchedEventType,omitempty"`
	MatchedPattern   string                `json:"matchedPattern,omitempty"`
	MatchedKeywords  []string              `json:"matchedKeywords"`
	StatusCode       int                   `json:"statusCode,omitempty"`
	Confidence       float64               `json:"confidence"`
	Threshold        float64               `json:"threshold"`
	CandidateScores  []CandidateScore      `json:"candidateScores"`
	UnknownReasons   []string              `json:"unknownReasons,omitempty"`
	Redactions       []DiagnosticRedaction `json:"redactions"`
}

type Result struct {
	Fields
	ID                 string          `json:"id"`
	EventType          string          `json:"eventType"`
	Severity           schema.Severity `json:"severity"`
	Component          string          `json:"component"`
	Service            string          `json:"service"`
	Confidence         float64         `json:"confidence"`
	MatchedBy          MatchedBy       `json:"matchedBy"`
	SanitizedLog       string          `json:"sanitizedLog"`
	OriginalLogPreview string          `json:"originalLogPreview"`
	Timestamp          string          `json:"timestamp"`
	Diagnostic         *Diagnostic     `json:"diagnostic,omitempty"`
}

type Output struct {
	Result          Result
	RedactionCounts redaction.Counts
}

const keywordThreshold = 0.55

var (
	servicePrefixPattern = regexp.MustCompile(`^\[([a-zA-Z0-9_-]{1,64})\]`)
	statusCodePattern    = regexp.MustCompile(`(?i)\b(?:status(?:_code)?\s*=\s*(500|502|503|504)|http(?:/1\.[01])?\s+(500|502|503|504))\b`)
)

func Classify(logLine string, explicitService string, eventSchema schema.EventSchema) Output {
	redacted := redaction.Redact(logLine)
	normalized := Normalize(redacted.Sanitized)
	service := extractService(redacted.Sanitized, explicitService)
	statusCode := detectStatusCode(redacted.Sanitized)
	// Decide in schema order even when the winner falls outside the diagnostic top five.
	var pattern, http5xx, best *schema.EventDefinition
	var match, httpScore CandidateScore
	var bestKeywords []string
	bestConfidence := 0.0
	scores := make([]CandidateScore, 0, 5)
	for i := range eventSchema.Events {
		event := &eventSchema.Events[i]
		if event.Name == "UNKNOWN" {
			continue
		}
		score := scoreCandidate(*event, normalized, statusCode)
		scores = insertScore(scores, score)
		if pattern == nil && len(score.MatchedPatterns) > 0 {
			pattern, match = event, score
		}
		if event.Name == "HTTP_5XX" {
			http5xx, httpScore = event, score
		}
		if len(score.MatchedKeywords) >= 2 {
			confidence := ConfidenceFromKeywords(len(score.MatchedKeywords), len(event.Keywords))
			if confidence > bestConfidence {
				best, bestConfidence, bestKeywords = event, confidence, score.MatchedKeywords
			}
		}
	}
	for i := range scores {
		if len(scores[i].Reasons) == 0 {
			scores[i].Reasons = []string{"below threshold"}
		}
	}

	if pattern != nil {
		diagnostic := Diagnostic{
			Decision:         "matched",
			Strategy:         "pattern",
			MatchedEventType: pattern.Name,
			MatchedPattern:   match.MatchedPatterns[0],
			MatchedKeywords:  match.MatchedKeywords,
			Confidence:       0.95,
			Threshold:        keywordThreshold,
			CandidateScores:  scores,
			Redactions:       redactionSummary(redacted.Counts),
		}
		return Output{
			Result:          toResult(*pattern, service, 0.95, MatchedByPattern, redacted.Sanitized, diagnostic),
			RedactionCounts: redacted.Counts,
		}
	}

	if http5xx != nil && statusCode != 0 {
		diagnostic := Diagnostic{
			Decision:         "matched",
			Strategy:         "status_code",
			MatchedEventType: http5xx.Name,
			MatchedKeywords:  httpScore.MatchedKeywords,
			StatusCode:       statusCode,
			Confidence:       0.9,
			Threshold:        keywordThreshold,
			CandidateScores:  scores,
			Redactions:       redactionSummary(redacted.Counts),
		}
		return Output{
			Result:          toResult(*http5xx, service, 0.9, MatchedByStatus, redacted.Sanitized, diagnostic),
			RedactionCounts: redacted.Counts,
		}
	}

	if best != nil && bestConfidence >= keywordThreshold {
		rounded := round3(bestConfidence)
		diagnostic := Diagnostic{
			Decision:         "matched",
			Strategy:         "keyword_score",
			MatchedEventType: best.Name,
			MatchedKeywords:  bestKeywords,
			Confidence:       rounded,
			Threshold:        keywordThreshold,
			CandidateScores:  scores,
			Redactions:       redactionSummary(redacted.Counts),
		}
		return Output{
			Result:          toResult(*best, service, rounded, MatchedByKeywords, redacted.Sanitized, diagnostic),
			RedactionCounts: redacted.Counts,
		}
	}

	unknown := schema.GetUnknownEvent(eventSchema)
	diagnostic := Diagnostic{
		Decision:        "unknown",
		Strategy:        "fallback_unknown",
		MatchedKeywords: []string{},
		Confidence:      0,
		Threshold:       keywordThreshold,
		CandidateScores: scores,
		UnknownReasons:  unknownReasons(statusCode, http5xx != nil),
		Redactions:      redactionSummary(redacted.Counts),
	}
	return Output{
		Result:          toResult(unknown, service, 0, MatchedByFallback, redacted.Sanitized, diagnostic),
		RedactionCounts: redacted.Counts,
	}
}

func Normalize(input string) string {
	// Most schema terms already use lower-case ASCII and single spaces.
	for i := 0; i < len(input); i++ {
		c := input[i]
		if c >= utf8.RuneSelf || ('A' <= c && c <= 'Z') || c < ' ' ||
			(c == ' ' && (i == 0 || i == len(input)-1 || input[i-1] == ' ')) {
			return strings.Join(strings.Fields(strings.ToLower(input)), " ")
		}
	}
	return input
}

func ConfidenceFromKeywords(matched int, total int) float64 {
	if matched == 0 || total == 0 {
		return 0
	}
	score := 0.5 + (float64(matched)/float64(total))*0.45
	if score > 0.9 {
		score = 0.9
	}
	return score
}

func matchedKeywords(normalizedLog string, event schema.EventDefinition) []string {
	seen := map[string]bool{}
	matches := []string{}
	for _, keyword := range event.Keywords {
		normalizedKeyword := Normalize(keyword)
		if normalizedKeyword == "" || seen[normalizedKeyword] {
			continue
		}
		seen[normalizedKeyword] = true
		if strings.Contains(normalizedLog, normalizedKeyword) {
			matches = append(matches, normalizedKeyword)
		}
	}
	return matches
}

func matchedPatterns(normalizedLog string, event schema.EventDefinition) []string {
	matches := []string{}
	for _, pattern := range event.Patterns {
		if normalizedPattern := Normalize(pattern); normalizedPattern != "" && strings.Contains(normalizedLog, normalizedPattern) {
			matches = append(matches, pattern)
		}
	}
	return matches
}

func scoreCandidate(event schema.EventDefinition, normalizedLog string, statusCode int) CandidateScore {
	patterns := matchedPatterns(normalizedLog, event)
	keywords := matchedKeywords(normalizedLog, event)
	reasons := []string{}
	score := 0.0
	if len(patterns) > 0 {
		score = 0.95
		reasons = append(reasons, "pattern match")
	}
	if event.Name == "HTTP_5XX" && statusCode != 0 {
		if score < 0.9 {
			score = 0.9
		}
		reasons = append(reasons, fmt.Sprintf("http status %d", statusCode))
	}
	if len(keywords) > 0 {
		keywordScore := ConfidenceFromKeywords(len(keywords), len(event.Keywords))
		if score < keywordScore {
			score = keywordScore
		}
		reasons = append(reasons, fmt.Sprintf("%d keyword%s matched", len(keywords), plural(len(keywords))))
		if len(keywords) < 2 {
			reasons = append(reasons, "keyword strategy requires at least 2 matched keywords")
		}
	}
	// Defer the common zero-score reason until the top five are known.
	if score > 0 && score < keywordThreshold {
		reasons = append(reasons, "below threshold")
	}
	return CandidateScore{
		EventType:       event.Name,
		Score:           round3(score),
		MatchedPatterns: patterns,
		MatchedKeywords: keywords,
		Reasons:         reasons,
	}
}

// insertScore keeps only the best five. Scores are rounded before comparison.
func insertScore(scores []CandidateScore, next CandidateScore) []CandidateScore {
	i := len(scores)
	for i > 0 {
		prev := scores[i-1]
		if prev.Score > next.Score || (prev.Score == next.Score && prev.EventType <= next.EventType) {
			break
		}
		i--
	}
	if i == cap(scores) {
		return scores
	}
	if len(scores) < cap(scores) {
		scores = scores[:len(scores)+1]
	}
	copy(scores[i+1:], scores[i:])
	scores[i] = next
	return scores
}

func toResult(event schema.EventDefinition, service string, confidence float64, matchedBy MatchedBy, sanitized string, diagnostic Diagnostic) Result {
	return Result{
		Fields:             extractFields(sanitized),
		ID:                 uuidV4(),
		EventType:          event.Name,
		Severity:           event.Severity,
		Component:          event.Component,
		Service:            service,
		Confidence:         confidence,
		MatchedBy:          matchedBy,
		SanitizedLog:       sanitized,
		OriginalLogPreview: preview(sanitized),
		Timestamp:          time.Now().UTC().Format(time.RFC3339Nano),
		Diagnostic:         &diagnostic,
	}
}

func extractService(sanitized string, explicit string) string {
	if strings.TrimSpace(explicit) != "" {
		return safeService(redaction.Redact(explicit).Sanitized)
	}
	matches := servicePrefixPattern.FindStringSubmatch(sanitized)
	if len(matches) > 1 {
		return safeService(matches[1])
	}
	return "unknown"
}

func safeService(input string) string {
	value := strings.ToLower(strings.TrimSpace(input))
	builder := strings.Builder{}
	lastDash := false
	for _, ch := range value {
		allowed := (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch == '_' || ch == '-'
		if allowed {
			builder.WriteRune(ch)
			lastDash = ch == '-'
		} else if !lastDash {
			builder.WriteRune('-')
			lastDash = true
		}
		if builder.Len() >= 64 {
			break
		}
	}
	out := strings.Trim(builder.String(), "-")
	if out == "" {
		return "unknown"
	}
	return out
}

func detectStatusCode(sanitized string) int {
	if code := accessStatus(sanitized); code != 0 {
		switch code {
		case 500, 502, 503, 504:
			return code
		default:
			return 0
		}
	}
	matches := statusCodePattern.FindStringSubmatch(sanitized)
	if len(matches) < 3 {
		return 0
	}
	value := matches[1]
	if value == "" {
		value = matches[2]
	}
	var code int
	fmt.Sscanf(value, "%d", &code)
	return code
}

func redactionSummary(counts redaction.Counts) []DiagnosticRedaction {
	all := []DiagnosticRedaction{
		{FieldType: "email", Count: counts.Email},
		{FieldType: "token", Count: counts.Token},
		{FieldType: "uuid", Count: counts.UUID},
		{FieldType: "id", Count: counts.ID},
		{FieldType: "ip", Count: counts.IP},
		{FieldType: "secret", Count: counts.Secret},
	}
	out := []DiagnosticRedaction{}
	for _, item := range all {
		if item.Count > 0 {
			out = append(out, item)
		}
	}
	return out
}

func unknownReasons(statusCode int, hasHTTP5xx bool) []string {
	reasons := []string{"No event pattern matched the sanitized log."}
	if statusCode == 0 {
		reasons = append(reasons, "No supported HTTP 5xx status code was detected.")
	} else if !hasHTTP5xx {
		reasons = append(reasons, "A 5xx status code was detected, but schema does not define HTTP_5XX.")
	}
	reasons = append(reasons, "No keyword score reached threshold 0.55 with at least 2 matched keywords.")
	return reasons
}

func preview(input string) string {
	if len(input) <= 160 {
		return input
	}
	end := 157
	for end > 0 && !utf8.RuneStart(input[end]) {
		end--
	}
	return input[:end] + "..."
}

func uuidV4() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}

func plural(count int) string {
	if count == 1 {
		return ""
	}
	return "s"
}

func round3(value float64) float64 {
	return float64(int(value*1000+0.5)) / 1000
}
