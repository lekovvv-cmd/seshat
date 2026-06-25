package sources

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"time"
)

type sourceFailure struct {
	reason  string
	message string
}

func (f sourceFailure) Error() string {
	return f.message
}

func (r *Registry) runFileTail(ctx context.Context, id string, config FileTailConfig) {
	defer r.markStopped(id)

	offset := int64(0)
	partial := ""
	initialized := false
	ticker := time.NewTicker(config.PollInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		if !initialized {
			nextOffset, err := initialOffset(config)
			if err != nil {
				r.markFailure(id, failureReason(err), err.Error())
				if !waitForNextPoll(ctx, ticker) {
					return
				}
				continue
			}
			offset = nextOffset
			initialized = true
			r.markRunning(id)
		}

		if err := r.pollFile(id, config.Path, &offset, &partial); err != nil {
			r.markFailure(id, failureReason(err), err.Error())
		} else {
			r.markRunning(id)
		}

		if !waitForNextPoll(ctx, ticker) {
			return
		}
	}
}

func waitForNextPoll(ctx context.Context, ticker *time.Ticker) bool {
	select {
	case <-ctx.Done():
		return false
	case <-ticker.C:
		return true
	}
}

func initialOffset(config FileTailConfig) (int64, error) {
	if config.StartAt == StartAtBeginning {
		return 0, nil
	}
	info, err := os.Stat(config.Path)
	if err != nil {
		return 0, classifyFileError(err)
	}
	return info.Size(), nil
}

func (r *Registry) pollFile(id string, path string, offset *int64, partial *string) error {
	info, err := os.Stat(path)
	if err != nil {
		return classifyFileError(err)
	}
	if info.IsDir() {
		return sourceFailure{reason: "invalid_path", message: "file_tail path points to a directory"}
	}
	if info.Size() < *offset {
		*offset = 0
		*partial = ""
	}
	if info.Size() == *offset {
		return nil
	}

	file, err := os.Open(path)
	if err != nil {
		return classifyFileError(err)
	}
	defer file.Close()
	if _, err := file.Seek(*offset, io.SeekStart); err != nil {
		return sourceFailure{reason: "read_error", message: "could not seek file_tail source"}
	}
	data, err := io.ReadAll(file)
	if err != nil {
		return classifyFileError(err)
	}
	*offset += int64(len(data))
	r.processFileTailBytes(id, string(data), partial)
	return nil
}

func (r *Registry) processFileTailBytes(id string, chunk string, partial *string) {
	payload := *partial + chunk
	if payload == "" {
		return
	}
	complete := strings.HasSuffix(payload, "\n")
	lines := strings.Split(payload, "\n")
	if complete {
		*partial = ""
		lines = lines[:len(lines)-1]
	} else {
		*partial = lines[len(lines)-1]
		lines = lines[:len(lines)-1]
		if len(*partial) > r.maxLineBytes {
			r.recordLineRead(id)
			r.recordDropped(id, "line_too_long")
			*partial = ""
		}
	}
	for _, raw := range lines {
		line := strings.TrimSuffix(raw, "\r")
		r.processFileTailLine(id, line)
	}
}

func (r *Registry) processFileTailLine(id string, line string) {
	r.recordLineRead(id)
	if strings.TrimSpace(line) == "" {
		r.recordDropped(id, "empty")
		return
	}
	if len(line) > r.maxLineBytes {
		r.recordDropped(id, "line_too_long")
		return
	}
	service := r.sourceService(id)
	result, err := r.processor(line, service)
	if err != nil {
		r.markFailure(id, "classification_error", "classification failed for file_tail source")
		return
	}
	r.recordProcessed(id, result)
}

func (r *Registry) sourceService(id string) string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	record, ok := r.sources[id]
	if !ok {
		return ""
	}
	return record.source.Service
}

func classifyFileError(err error) error {
	if errors.Is(err, os.ErrNotExist) {
		return sourceFailure{reason: "file_not_found", message: "file_tail path does not exist"}
	}
	if errors.Is(err, os.ErrPermission) {
		return sourceFailure{reason: "permission_denied", message: "file_tail path is not readable"}
	}
	return sourceFailure{reason: "read_error", message: fmt.Sprintf("file_tail read failed: %s", err.Error())}
}

func failureReason(err error) string {
	var failure sourceFailure
	if errors.As(err, &failure) {
		return failure.reason
	}
	return "unknown"
}
