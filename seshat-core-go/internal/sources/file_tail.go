package sources

import (
	"bytes"
	"context"
	"errors"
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

type tailCursor struct {
	file     os.FileInfo
	offset   int64
	partial  []byte
	dropping bool
	buffer   []byte
}

func (r *Registry) runFileTail(ctx context.Context, id string, config FileTailConfig) {
	defer r.markStopped(id)
	cursor := &tailCursor{}
	ticker := time.NewTicker(config.PollInterval)
	defer ticker.Stop()

	for ctx.Err() == nil {
		err := r.pollFile(ctx, id, config, cursor)
		if ctx.Err() != nil {
			return
		}
		if err != nil {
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

func (r *Registry) pollFile(ctx context.Context, id string, config FileTailConfig, cursor *tailCursor) error {
	info, err := os.Stat(config.Path)
	if err != nil {
		return classifyFileError(err)
	}
	if !info.Mode().IsRegular() {
		return sourceFailure{reason: "invalid_path", message: "file_tail requires a regular file"}
	}
	if cursor.file != nil && os.SameFile(info, cursor.file) && info.Size() == cursor.offset {
		return nil
	}

	file, err := os.Open(config.Path)
	if err != nil {
		return classifyFileError(err)
	}
	defer file.Close()
	// Use the opened file's identity and size in case it rotated after Stat.
	info, err = file.Stat()
	if err != nil {
		return classifyFileError(err)
	}
	if cursor.file == nil && config.StartAt == StartAtEnd {
		cursor.offset = info.Size()
	} else if cursor.file == nil || !os.SameFile(info, cursor.file) || info.Size() < cursor.offset {
		cursor.offset = 0
		cursor.partial = nil
		cursor.dropping = false
	}
	cursor.file = info

	// Snapshot the size so a continuously growing file cannot monopolize a poll.
	for cursor.offset < info.Size() {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if cursor.buffer == nil {
			cursor.buffer = make([]byte, 32*1024)
		}
		size := min(int64(len(cursor.buffer)), info.Size()-cursor.offset)
		n, err := file.ReadAt(cursor.buffer[:size], cursor.offset)
		if n > 0 {
			r.processFileTailBytes(ctx, id, cursor.buffer[:n], cursor)
			cursor.offset += int64(n)
		}
		if err == io.EOF {
			break // truncated during this poll
		}
		if err != nil {
			return classifyFileError(err)
		}
	}
	return nil
}

func (r *Registry) processFileTailBytes(ctx context.Context, id string, chunk []byte, cursor *tailCursor) {
	for len(chunk) > 0 && ctx.Err() == nil {
		part, rest, complete := bytes.Cut(chunk, []byte{'\n'})
		chunk = rest
		if cursor.dropping {
			cursor.dropping = !complete
			continue
		}

		// Allow one trailing CR at the limit, including CRLF split across polls.
		length := len(cursor.partial) + len(part)
		if (len(part) > 0 && part[len(part)-1] == '\r') ||
			(len(part) == 0 && length > 0 && cursor.partial[length-1] == '\r') {
			length--
		}
		if length > r.maxLineBytes {
			r.recordLineRead(id)
			r.recordDropped(id, "line_too_long")
			cursor.partial = nil
			cursor.dropping = !complete
			continue
		}
		if !complete || len(cursor.partial) > 0 {
			cursor.partial = append(cursor.partial, part...)
			if !complete {
				return
			}
			part = cursor.partial
			cursor.partial = cursor.partial[:0]
		}
		r.processFileTailLine(id, string(bytes.TrimSuffix(part, []byte{'\r'})))
	}
}

func (r *Registry) processFileTailLine(id string, line string) {
	r.recordLineRead(id)
	if strings.TrimSpace(line) == "" {
		r.recordDropped(id, "empty")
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
	return sourceFailure{reason: "read_error", message: "file_tail read failed"}
}

func failureReason(err error) string {
	var failure sourceFailure
	if errors.As(err, &failure) {
		return failure.reason
	}
	return "unknown"
}
