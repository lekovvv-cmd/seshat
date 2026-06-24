package schema

type Severity string

const (
	SeverityLow      Severity = "low"
	SeverityMedium   Severity = "medium"
	SeverityHigh     Severity = "high"
	SeverityCritical Severity = "critical"
	SeverityUnknown  Severity = "unknown"
)

type Examples struct {
	Positive []string `json:"positive"`
	Negative []string `json:"negative"`
}

type EventDefinition struct {
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Severity    Severity  `json:"severity"`
	Component   string    `json:"component"`
	Patterns    []string  `json:"patterns"`
	Keywords    []string  `json:"keywords"`
	Examples    *Examples `json:"examples,omitempty"`
}

type EventSchema struct {
	Version string            `json:"version"`
	Events  []EventDefinition `json:"events"`
}

type LoadedSchema struct {
	RawYAML string
	Schema  EventSchema
}

type ValidationIssue struct {
	Path    string `json:"path"`
	Message string `json:"message"`
}
