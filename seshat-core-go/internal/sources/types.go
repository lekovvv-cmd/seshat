package sources

import "time"

type SourceType string

const (
	SourceTypeFileTail   SourceType = "file_tail"
	SourceTypeDockerLogs SourceType = "docker_logs"
	SourceTypeHTTPIngest SourceType = "http_ingest"
	SourceTypeStdin      SourceType = "stdin"
	SourceTypeManual     SourceType = "manual"
)

type SourceStatus string

const (
	StatusConfigured SourceStatus = "configured"
	StatusStarting   SourceStatus = "starting"
	StatusRunning    SourceStatus = "running"
	StatusStopping   SourceStatus = "stopping"
	StatusStopped    SourceStatus = "stopped"
	StatusDegraded   SourceStatus = "degraded"
	StatusError      SourceStatus = "error"
)

type SourceOrigin string

const (
	OriginAPI    SourceOrigin = "api"
	OriginConfig SourceOrigin = "config"
)

type FileTailStartAt string

const (
	StartAtEnd       FileTailStartAt = "end"
	StartAtBeginning FileTailStartAt = "beginning"
)

type Counters struct {
	LinesRead      int `json:"lines_read"`
	LinesProcessed int `json:"lines_processed"`
	LinesDropped   int `json:"lines_dropped"`
	EventsEmitted  int `json:"events_emitted"`
	UnknownEvents  int `json:"unknown_events"`
	Redactions     int `json:"redactions"`
}

type Source struct {
	ID                 string         `json:"id"`
	Name               string         `json:"name"`
	Type               SourceType     `json:"type"`
	Origin             SourceOrigin   `json:"origin"`
	Status             SourceStatus   `json:"status"`
	Service            string         `json:"service"`
	CreatedAt          string         `json:"created_at"`
	StartedAt          *string        `json:"started_at"`
	StoppedAt          *string        `json:"stopped_at"`
	LastSeenAt         *string        `json:"last_seen_at"`
	LastError          *string        `json:"last_error"`
	Counters           Counters       `json:"counters"`
	LastReadAgeSeconds *float64       `json:"last_read_age_seconds,omitempty"`
	ConfigSummary      map[string]any `json:"config_summary"`
}

type Summary struct {
	Total          int     `json:"total"`
	Configured     int     `json:"configured"`
	Running        int     `json:"running"`
	Stopped        int     `json:"stopped"`
	Degraded       int     `json:"degraded"`
	Error          int     `json:"error"`
	LastActivityAt *string `json:"last_activity_at"`
}

type CreateRequest struct {
	Name    string         `json:"name"`
	Type    SourceType     `json:"type"`
	Service string         `json:"service"`
	Config  map[string]any `json:"config"`
	Start   bool           `json:"start"`
	Origin  SourceOrigin   `json:"-"`
}

type ProcessResult struct {
	EventType  string
	Redactions int
}

type Processor func(line string, service string) (ProcessResult, error)

type FileTailConfig struct {
	checkpointKey  string
	root, relative string
	Path           string
	StartAt        FileTailStartAt
	PollInterval   time.Duration
	PollIntervalMS int
}

type RegistryOptions struct {
	Positions       map[string]Position
	FileRoots       []string
	MinPollInterval time.Duration
	MaxPollInterval time.Duration
	MaxLineBytes    int
}

type MetricStatusCounter struct {
	SourceType SourceType
	Status     SourceStatus
	Count      int
}

type MetricServiceCounter struct {
	SourceType SourceType
	Service    string
	Count      int
}

type MetricReasonCounter struct {
	SourceType SourceType
	Reason     string
	Count      int
}

type MetricLastSeen struct {
	SourceType SourceType
	Service    string
	Timestamp  float64
}

type MetricsSnapshot struct {
	SourcesByStatus []MetricStatusCounter
	LinesRead       []MetricServiceCounter
	LinesProcessed  []MetricServiceCounter
	LinesDropped    []MetricReasonCounter
	Errors          []MetricReasonCounter
	LastSeen        []MetricLastSeen
	Running         []MetricServiceCounter
}
