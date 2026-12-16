package sources

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestTailBoundaries(t *testing.T) {
	var lines []string
	r := NewRegistryWithOptions(func(line, service string) (ProcessResult, error) {
		lines = append(lines, line)
		return ProcessResult{}, nil
	}, RegistryOptions{MaxLineBytes: 4})
	source, err := r.Create(CreateRequest{Config: map[string]any{"path": "app.log"}})
	if err != nil {
		t.Fatal(err)
	}
	cursor := &tailCursor{}
	for _, chunk := range []string{"ab", "cd\r", "\n12345", strings.Repeat("x", 64000), "tail\nok\n", "skip!\n", "\r\nend", "\n"} {
		r.processFileTailBytes(context.Background(), source.ID, []byte(chunk), cursor)
		if len(cursor.partial) > 5 {
			t.Fatal("buffered an overlong line")
		}
	}
	if !reflect.DeepEqual(lines, []string{"abcd", "ok", "end"}) {
		t.Fatalf("unexpected lines: %q", lines)
	}
	got, _ := r.Get(source.ID)
	if got.Counters.LinesRead != 6 || got.Counters.LinesDropped != 3 || got.Counters.LinesProcessed != 3 {
		t.Fatalf("expected one count per physical line: %+v", got.Counters)
	}
}

func TestTailRotationAndTruncation(t *testing.T) {
	path := filepath.Join(t.TempDir(), "app.log")
	var lines []string
	r := NewRegistry(func(line, service string) (ProcessResult, error) {
		lines = append(lines, line)
		return ProcessResult{}, nil
	})
	cursor := &tailCursor{buffer: make([]byte, 3)}
	poll := func(content string) {
		t.Helper()
		if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := r.pollFile(context.Background(), "id", FileTailConfig{Path: path, StartAt: StartAtEnd}, cursor); err != nil {
			t.Fatal(err)
		}
	}
	poll("old\n")
	poll("old\npart")
	if err := os.Rename(path, path+".1"); err != nil {
		t.Fatal(err)
	}
	poll("rotated\n")
	poll("rotated\nmore")
	poll("new\n")
	if !reflect.DeepEqual(lines, []string{"rotated", "new"}) {
		t.Fatalf("unexpected lines after rotation and truncation: %q", lines)
	}
}

func TestTailCancellationDuringReplay(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	calls := 0
	r := NewRegistry(func(line, service string) (ProcessResult, error) {
		calls++
		cancel()
		return ProcessResult{}, nil
	})
	r.processFileTailBytes(ctx, "id", []byte("one\ntwo\nthree\n"), &tailCursor{})
	if calls != 1 {
		t.Fatalf("expected to stop after first line, processed %d", calls)
	}
}
