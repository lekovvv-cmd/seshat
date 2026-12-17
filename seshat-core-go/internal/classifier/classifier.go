package classifier

import (
	"crypto/rand"
	"fmt"
	"regexp"
	"sort"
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
	candidates := schema.NonUnknownEvents(eventSchema)
	statusCode := detectStatusCode(redacted.Sanitized)
	scores := candidateScores(candidates, normalized, statusCode)

	httpIndex := -1
	for i, event := range candidates {
		if event.Name == "HTTP_5XX" {
			httpIndex = i
		}
		if len(scores[i].MatchedPatterns) > 0 {
			match := scores[i]
			diagnostic := Diagnostic{
				Decision:         "matched",
				Strategy:         "pattern",
				MatchedEventType: event.Name,
				MatchedPattern:   match.MatchedPatterns[0],
				MatchedKeywords:  match.MatchedKeywords,
				Confidence:       0.95,
				Threshold:        keywordThreshold,
				CandidateScores:  rankedScores(scores),
				Redactions:       redactionSummary(redacted.Counts),
			}
			return Output{
				Result:          toResult(event, service, 0.95, MatchedByPattern, redacted.Sanitized, diagnostic),
				RedactionCounts: redacted.Counts,
			}
		}
	}

	if httpIndex >= 0 && statusCode != 0 {
		http5xx := candidates[httpIndex]
		keywords := scores[httpIndex].MatchedKeywords
		diagnostic := Diagnostic{
			Decision:         "matched",
			Strategy:         "status_code",
			MatchedEventType: http5xx.Name,
			MatchedKeywords:  keywords,
			StatusCode:       statusCode,
			Confidence:       0.9,
			Threshold:        keywordThreshold,
			CandidateScores:  rankedScores(scores),
			Redactions:       redactionSummary(redacted.Counts),
		}
		return Output{
			Result:          toResult(http5xx, service, 0.9, MatchedByStatus, redacted.Sanitized, diagnostic),
			RedactionCounts: redacted.Counts,
		}
	}

	var best *schema.EventDefinition
	bestConfidence := 0.0
	bestKeywords := []string{}
	for i := range candidates {
		event := candidates[i]
		keywords := scores[i].MatchedKeywords
		if len(keywords) < 2 {
			continue
		}
		confidence := ConfidenceFromKeywords(len(keywords), len(event.Keywords))
		if confidence > bestConfidence {
			best = &candidates[i]
			bestConfidence = confidence
			bestKeywords = keywords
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
			CandidateScores:  rankedScores(scores),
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
		CandidateScores: rankedScores(scores),
		UnknownReasons:  unknownReasons(statusCode, httpIndex >= 0),
		Redactions:      redactionSummary(redacted.Counts),
	}
	return Output{
		Result:          toResult(unknown, service, 0, MatchedByFallback, redacted.Sanitized, diagnostic),
		RedactionCounts: redacted.Counts,
	}
}

func Normalize(input string) string {
	return strings.Join(strings.Fields(strings.ToLower(strings.TrimSpace(input))), " ")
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

func candidateScores(candidates []schema.EventDefinition, normalizedLog string, statusCode int) []CandidateScore {
	scores := make([]CandidateScore, 0, len(candidates))
	for _, event := range candidates {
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
		if score < keywordThreshold && len(patterns) == 0 && !(event.Name == "HTTP_5XX" && statusCode != 0) {
			reasons = append(reasons, "below threshold")
		}
		scores = append(scores, CandidateScore{
			EventType:       event.Name,
			Score:           round3(score),
			MatchedPatterns: patterns,
			MatchedKeywords: keywords,
			Reasons:         reasons,
		})
	}
	return scores
}

// Rank only after the decision. Match precedence follows schema order.
func rankedScores(scores []CandidateScore) []CandidateScore {
	sort.Slice(scores, func(i, j int) bool {
		if scores[i].Score == scores[j].Score {
			return scores[i].EventType < scores[j].EventType
		}
		return scores[i].Score > scores[j].Score
	})
	if len(scores) > 5 {
		// Retained events should not keep every candidate in a large schema alive.
		return append([]CandidateScore(nil), scores[:5]...)
	}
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
