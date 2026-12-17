package sources

import (
	"context"
	"errors"
	"fmt"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/filepolicy"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	defaultPollInterval = time.Second
	minPollInterval     = 10 * time.Millisecond
	maxPollInterval     = time.Minute
	defaultMaxLineBytes = 64 * 1024
)

type sourceRecord struct {
	metricService string
	source        Source
	config        FileTailConfig
	cancel        context.CancelFunc
	done          chan struct{}
}

type Registry struct {
	positions       map[string]Position
	roots           []string
	services        map[string]bool
	mu              sync.RWMutex
	processor       Processor
	sources         map[string]*sourceRecord
	nextID          int
	maxLineBytes    int
	minPollInterval time.Duration
	maxPollInterval time.Duration
	errors          map[string]MetricReasonCounter
	dropped         map[string]MetricReasonCounter
}

func NewRegistry(processor Processor) *Registry {
	return NewRegistryWithOptions(processor, RegistryOptions{})
}

func NewRegistryWithOptions(processor Processor, options RegistryOptions) *Registry {
	if options.MinPollInterval <= 0 {
		options.MinPollInterval = minPollInterval
	}
	if options.MaxPollInterval <= 0 {
		options.MaxPollInterval = maxPollInterval
	}
	if options.MaxLineBytes <= 0 {
		options.MaxLineBytes = defaultMaxLineBytes
	}
	return &Registry{positions: options.Positions,
		services: map[string]bool{}, roots: options.FileRoots,
		processor:       processor,
		sources:         map[string]*sourceRecord{},
		maxLineBytes:    options.MaxLineBytes,
		minPollInterval: options.MinPollInterval,
		maxPollInterval: options.MaxPollInterval,
		errors:          map[string]MetricReasonCounter{},
		dropped:         map[string]MetricReasonCounter{},
	}
}

func (r *Registry) Create(request CreateRequest) (Source, error) {
	if request.Type == "" {
		request.Type = SourceTypeFileTail
	}
	if request.Type != SourceTypeFileTail {
		return Source{}, fmt.Errorf("source type %q is planned but not implemented in Stage 2", request.Type)
	}
	config, err := r.parseFileTailConfig(request.Config)
	if err != nil {
		return Source{}, err
	}
	name := strings.TrimSpace(request.Name)
	if name == "" {
		name = "file-tail"
	}
	service := safeLabelValue(request.Service)
	origin := request.Origin
	if origin == "" {
		origin = OriginAPI
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)

	r.mu.Lock()
	if origin == OriginConfig && r.positions != nil {
		config.checkpointKey = sourceKey(name, config.Path, service)
	}
	label := sourceServiceLabel(service)
	if !r.services[label] && len(r.services) >= 128 {
		label = "__overflow__"
	} else {
		r.services[label] = true
	}
	r.nextID++
	id := fmt.Sprintf("src_%06d", r.nextID)
	record := &sourceRecord{metricService: label,
		source: Source{
			ID:            id,
			Name:          name,
			Type:          request.Type,
			Origin:        origin,
			Status:        StatusConfigured,
			Service:       service,
			CreatedAt:     now,
			ConfigSummary: fileTailSummary(config),
		},
		config: config,
	}
	r.sources[id] = record
	source := cloneSource(record.source)
	r.mu.Unlock()

	if request.Start {
		return r.Start(id)
	}
	return source, nil
}

func (r *Registry) List() []Source {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]Source, 0, len(r.sources))
	for _, record := range r.sources {
		out = append(out, cloneSourceWithAge(record.source))
	}
	sort.Slice(out, func(i, j int) bool {
		return out[i].ID < out[j].ID
	})
	return out
}

func (r *Registry) Get(id string) (Source, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	record, ok := r.sources[id]
	if !ok {
		return Source{}, false
	}
	return cloneSourceWithAge(record.source), true
}

func (r *Registry) Start(id string) (Source, error) {
	r.mu.Lock()
	record, ok := r.sources[id]
	if !ok {
		r.mu.Unlock()
		return Source{}, errors.New("source not found")
	}
	if record.cancel != nil {
		source := cloneSourceWithAge(record.source)
		r.mu.Unlock()
		return source, nil
	}
	if record.source.Type != SourceTypeFileTail {
		r.mu.Unlock()
		return Source{}, fmt.Errorf("source type %q cannot be started in Stage 2", record.source.Type)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	now := time.Now().UTC().Format(time.RFC3339Nano)
	record.cancel = cancel
	record.done = done
	record.source.Status = StatusStarting
	record.source.StartedAt = &now
	record.source.StoppedAt = nil
	record.source.LastError = nil
	source := cloneSourceWithAge(record.source)
	config := record.config
	r.mu.Unlock()

	go func() {
		defer close(done)
		r.runFileTail(ctx, id, config)
	}()
	return source, nil
}

func (r *Registry) Stop(id string) (Source, error) {
	r.mu.Lock()
	record, ok := r.sources[id]
	if !ok {
		r.mu.Unlock()
		return Source{}, errors.New("source not found")
	}
	cancel := record.cancel
	done := record.done
	if cancel == nil {
		now := time.Now().UTC().Format(time.RFC3339Nano)
		record.source.Status = StatusStopped
		record.source.StoppedAt = &now
		record.source.LastError = nil
		source := cloneSourceWithAge(record.source)
		r.mu.Unlock()
		return source, nil
	}
	record.source.Status = StatusStopping
	source := cloneSourceWithAge(record.source)
	r.mu.Unlock()

	cancel()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
	}
	if latest, ok := r.Get(id); ok {
		return latest, nil
	}
	return source, nil
}

func (r *Registry) Delete(id string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	record, ok := r.sources[id]
	if !ok {
		return errors.New("source not found")
	}
	if record.cancel != nil || record.source.Status == StatusRunning || record.source.Status == StatusStarting || record.source.Status == StatusStopping || record.source.Status == StatusDegraded {
		return errors.New("stop source before deleting it")
	}
	if record.source.Origin == OriginConfig {
		return errors.New("config-managed source cannot be deleted from runtime API; edit seshat.yaml and restart")
	}
	delete(r.sources, id)
	return nil
}

func (r *Registry) Shutdown() {
	ids := []string{}
	r.mu.RLock()
	for id := range r.sources {
		ids = append(ids, id)
	}
	r.mu.RUnlock()
	for _, id := range ids {
		_, _ = r.Stop(id)
	}
}

func (r *Registry) Summary() Summary {
	r.mu.RLock()
	defer r.mu.RUnlock()
	summary := Summary{}
	for _, record := range r.sources {
		summary.Total++
		switch record.source.Status {
		case StatusConfigured:
			summary.Configured++
		case StatusRunning:
			summary.Running++
		case StatusStopped, StatusStopping:
			summary.Stopped++
		case StatusDegraded:
			summary.Degraded++
		case StatusError:
			summary.Error++
		}
		if record.source.LastSeenAt != nil && (summary.LastActivityAt == nil || *record.source.LastSeenAt > *summary.LastActivityAt) {
			value := *record.source.LastSeenAt
			summary.LastActivityAt = &value
		}
	}
	return summary
}

func (r *Registry) MetricsSnapshot() MetricsSnapshot {
	r.mu.RLock()
	defer r.mu.RUnlock()
	statusCounts := map[string]MetricStatusCounter{}
	linesRead := map[string]MetricServiceCounter{}
	linesProcessed := map[string]MetricServiceCounter{}
	running := map[string]MetricServiceCounter{}
	lastSeen := map[string]MetricLastSeen{}

	for _, record := range r.sources {
		source := record.source
		statusKey := string(source.Type) + "\x00" + string(source.Status)
		statusCounter := statusCounts[statusKey]
		statusCounter.SourceType = source.Type
		statusCounter.Status = source.Status
		statusCounter.Count++
		statusCounts[statusKey] = statusCounter

		service := record.metricService
		serviceKey := string(source.Type) + "\x00" + service
		readCounter := linesRead[serviceKey]
		readCounter.SourceType = source.Type
		readCounter.Service = service
		readCounter.Count += source.Counters.LinesRead
		linesRead[serviceKey] = readCounter

		processedCounter := linesProcessed[serviceKey]
		processedCounter.SourceType = source.Type
		processedCounter.Service = service
		processedCounter.Count += source.Counters.LinesProcessed
		linesProcessed[serviceKey] = processedCounter

		if source.Status == StatusRunning {
			runningCounter := running[serviceKey]
			runningCounter.SourceType = source.Type
			runningCounter.Service = service
			runningCounter.Count++
			running[serviceKey] = runningCounter
		}
		if source.LastSeenAt != nil {
			if parsed, err := time.Parse(time.RFC3339Nano, *source.LastSeenAt); err == nil {
				last := lastSeen[serviceKey]
				if parsed.Unix() > int64(last.Timestamp) {
					last.SourceType = source.Type
					last.Service = service
					last.Timestamp = float64(parsed.Unix())
					lastSeen[serviceKey] = last
				}
			}
		}
	}
	return MetricsSnapshot{
		SourcesByStatus: sortedStatusCounters(statusCounts),
		LinesRead:       sortedServiceCounters(linesRead),
		LinesProcessed:  sortedServiceCounters(linesProcessed),
		LinesDropped:    sortedReasonCounters(r.dropped),
		Errors:          sortedReasonCounters(r.errors),
		LastSeen:        sortedLastSeen(lastSeen),
		Running:         sortedServiceCounters(running),
	}
}

func (r *Registry) markRunning(id string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	record, ok := r.sources[id]
	if !ok || record.source.Status == StatusStopping || record.source.Status == StatusStopped {
		return
	}
	record.source.Status = StatusRunning
	record.source.LastError = nil
}

func (r *Registry) markStopped(id string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	record, ok := r.sources[id]
	if !ok {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	record.source.Status = StatusStopped
	record.source.StoppedAt = &now
	record.source.LastError = nil
	record.cancel = nil
	record.done = nil
}

func (r *Registry) markFailure(id string, reason string, message string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	record, ok := r.sources[id]
	if !ok || record.source.Status == StatusStopping || record.source.Status == StatusStopped {
		return
	}
	record.source.Status = StatusDegraded
	record.source.LastError = &message
	r.incrementErrorLocked(record.source.Type, reason)
}

func (r *Registry) recordLineRead(id string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	record, ok := r.sources[id]
	if !ok {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	record.source.Counters.LinesRead++
	record.source.LastSeenAt = &now
}

func (r *Registry) recordDropped(id string, reason string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	record, ok := r.sources[id]
	if !ok {
		return
	}
	record.source.Counters.LinesDropped++
	r.incrementDroppedLocked(record.source.Type, reason)
}

func (r *Registry) recordProcessed(id string, result ProcessResult) {
	r.mu.Lock()
	defer r.mu.Unlock()
	record, ok := r.sources[id]
	if !ok {
		return
	}
	record.source.Counters.LinesProcessed++
	record.source.Counters.EventsEmitted++
	record.source.Counters.Redactions += result.Redactions
	if result.EventType == "UNKNOWN" {
		record.source.Counters.UnknownEvents++
	}
}

func (r *Registry) incrementErrorLocked(sourceType SourceType, reason string) {
	key := string(sourceType) + "\x00" + reason
	counter := r.errors[key]
	counter.SourceType = sourceType
	counter.Reason = safeReason(reason)
	counter.Count++
	r.errors[key] = counter
}

func (r *Registry) incrementDroppedLocked(sourceType SourceType, reason string) {
	key := string(sourceType) + "\x00" + reason
	counter := r.dropped[key]
	counter.SourceType = sourceType
	counter.Reason = safeReason(reason)
	counter.Count++
	r.dropped[key] = counter
}

func (r *Registry) parseFileTailConfig(config map[string]any) (FileTailConfig, error) {
	out := FileTailConfig{
		StartAt:        StartAtEnd,
		PollInterval:   defaultPollInterval,
		PollIntervalMS: int(defaultPollInterval / time.Millisecond),
	}
	if config == nil {
		return out, errors.New("file_tail config.path is required")
	}
	path, ok := stringValue(config["path"])
	if !ok || strings.TrimSpace(path) == "" {
		return out, errors.New("file_tail config.path is required")
	}
	out.Path = strings.TrimSpace(path)
	if r.roots != nil {
		out.root, out.relative, ok = filepolicy.Resolve(out.Path, r.roots)
		if !ok {
			return out, errors.New("source path outside approved directories")
		}
	}
	if startAt, ok := stringValue(config["start_at"]); ok && strings.TrimSpace(startAt) != "" {
		switch FileTailStartAt(strings.ToLower(strings.TrimSpace(startAt))) {
		case StartAtEnd:
			out.StartAt = StartAtEnd
		case StartAtBeginning:
			out.StartAt = StartAtBeginning
		default:
			return out, errors.New("file_tail config.start_at must be end or beginning")
		}
	}
	if interval, ok := intValue(config["poll_interval_ms"]); ok {
		duration := time.Duration(interval) * time.Millisecond
		if duration < r.minPollInterval || duration > r.maxPollInterval {
			return out, fmt.Errorf("file_tail config.poll_interval_ms must be between %d and %d", int(r.minPollInterval/time.Millisecond), int(r.maxPollInterval/time.Millisecond))
		}
		out.PollInterval = duration
		out.PollIntervalMS = interval
	}
	return out, nil
}

func fileTailSummary(config FileTailConfig) map[string]any {
	return map[string]any{
		"path":             config.Path,
		"start_at":         string(config.StartAt),
		"poll_interval_ms": config.PollIntervalMS,
	}
}

func stringValue(value any) (string, bool) {
	switch typed := value.(type) {
	case string:
		return typed, true
	default:
		return "", false
	}
}

func intValue(value any) (int, bool) {
	switch typed := value.(type) {
	case int:
		return typed, true
	case int64:
		return int(typed), true
	case float64:
		if typed == float64(int(typed)) {
			return int(typed), true
		}
	}
	return 0, false
}

func cloneSource(source Source) Source {
	out := source
	if source.StartedAt != nil {
		value := *source.StartedAt
		out.StartedAt = &value
	}
	if source.StoppedAt != nil {
		value := *source.StoppedAt
		out.StoppedAt = &value
	}
	if source.LastSeenAt != nil {
		value := *source.LastSeenAt
		out.LastSeenAt = &value
	}
	if source.LastError != nil {
		value := *source.LastError
		out.LastError = &value
	}
	out.ConfigSummary = map[string]any{}
	for key, value := range source.ConfigSummary {
		out.ConfigSummary[key] = value
	}
	return out
}

func cloneSourceWithAge(source Source) Source {
	out := cloneSource(source)
	if out.LastSeenAt != nil {
		if parsed, err := time.Parse(time.RFC3339Nano, *out.LastSeenAt); err == nil {
			age := time.Since(parsed).Seconds()
			out.LastReadAgeSeconds = &age
		}
	}
	return out
}

func safeLabelValue(input string) string {
	value := strings.ToLower(strings.TrimSpace(input))
	if value == "" {
		return ""
	}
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
	return strings.Trim(builder.String(), "-")
}

func sourceServiceLabel(input string) string {
	if input == "" {
		return "auto"
	}
	return input
}

func safeReason(input string) string {
	return safeLabelValue(input)
}

func sortedStatusCounters(input map[string]MetricStatusCounter) []MetricStatusCounter {
	out := make([]MetricStatusCounter, 0, len(input))
	for _, counter := range input {
		out = append(out, counter)
	}
	sort.Slice(out, func(i, j int) bool {
		left := string(out[i].SourceType) + string(out[i].Status)
		right := string(out[j].SourceType) + string(out[j].Status)
		return left < right
	})
	return out
}

func sortedServiceCounters(input map[string]MetricServiceCounter) []MetricServiceCounter {
	out := make([]MetricServiceCounter, 0, len(input))
	for _, counter := range input {
		out = append(out, counter)
	}
	sort.Slice(out, func(i, j int) bool {
		left := string(out[i].SourceType) + out[i].Service
		right := string(out[j].SourceType) + out[j].Service
		return left < right
	})
	return out
}

func sortedReasonCounters(input map[string]MetricReasonCounter) []MetricReasonCounter {
	out := make([]MetricReasonCounter, 0, len(input))
	for _, counter := range input {
		out = append(out, counter)
	}
	sort.Slice(out, func(i, j int) bool {
		left := string(out[i].SourceType) + out[i].Reason
		right := string(out[j].SourceType) + out[j].Reason
		return left < right
	})
	return out
}

func sortedLastSeen(input map[string]MetricLastSeen) []MetricLastSeen {
	out := make([]MetricLastSeen, 0, len(input))
	for _, item := range input {
		out = append(out, item)
	}
	sort.Slice(out, func(i, j int) bool {
		left := string(out[i].SourceType) + out[i].Service
		right := string(out[j].SourceType) + out[j].Service
		return left < right
	})
	return out
}
