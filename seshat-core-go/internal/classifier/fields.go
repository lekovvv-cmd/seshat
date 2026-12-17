package classifier

import (
	"regexp"
	"strconv"
	"strings"
	"time"
)

type Fields struct {
	DurationMS  *float64 `json:"durationMs,omitempty"`
	HTTPStatus  *int     `json:"httpStatus,omitempty"`
	EventTime   string   `json:"eventTime,omitempty"`
	ParseErrors []string `json:"parseErrors,omitempty"`
}

var (
	attribute     = regexp.MustCompile(`(?i)\b(duration_ms|duration|latency|http_status|status_code|status|event_time|timestamp)"?\s*[:=]\s*"?([^\s,}"']*)`)
	httpResponse  = regexp.MustCompile(`(?i)\bHTTP/[0-9.]+\s+([0-9]{3})\b`)
	durationValue = regexp.MustCompile(`^([0-9]+(?:\.[0-9]+)?)(ns|us|µs|ms|s|m)?$`)
)

func extractFields(sanitized string) Fields {
	var f Fields
	var durationSeen, statusSeen, timeSeen bool
	for _, m := range attribute.FindAllStringSubmatch(sanitized, -1) {
		key, value := strings.ToLower(m[1]), m[2]
		switch key {
		case "duration", "duration_ms", "latency":
			if durationSeen {
				continue
			}
			durationSeen = true
			parts := durationValue.FindStringSubmatch(value)
			if parts != nil && (parts[2] != "" || key == "duration_ms") && (key != "duration_ms" || parts[2] == "" || parts[2] == "ms") {
				if key == "duration_ms" && parts[2] == "" {
					value += "ms"
				}
				if d, err := time.ParseDuration(value); err == nil {
					ms := float64(d) / float64(time.Millisecond)
					f.DurationMS = &ms
					continue
				}
			}
			f.ParseErrors = append(f.ParseErrors, "durationMs")
		case "status", "http_status", "status_code":
			if statusSeen {
				continue
			}
			statusSeen = true
			if n, err := strconv.Atoi(value); err == nil && len(value) == 3 && n >= 100 && n <= 599 {
				f.HTTPStatus = &n
			} else {
				f.ParseErrors = append(f.ParseErrors, "httpStatus")
			}
		case "event_time", "timestamp":
			if timeSeen {
				continue
			}
			timeSeen = true
			if t, err := time.Parse(time.RFC3339Nano, value); err == nil {
				f.EventTime = t.UTC().Format(time.RFC3339Nano)
			} else {
				f.ParseErrors = append(f.ParseErrors, "eventTime")
			}
		}
	}
	if !statusSeen {
		if m := httpResponse.FindStringSubmatch(sanitized); m != nil {
			n, _ := strconv.Atoi(m[1])
			if n >= 100 && n <= 599 {
				f.HTTPStatus = &n
			} else {
				f.ParseErrors = append(f.ParseErrors, "httpStatus")
			}
		}
	}
	return f
}
