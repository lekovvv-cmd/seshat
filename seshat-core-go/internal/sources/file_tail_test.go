package sources

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"strconv"
	"strings"
	"testing"
	"time"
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

func TestSourceBudget(t *testing.T) {
	r := NewRegistry(func(line, service string) (ProcessResult, error) { return ProcessResult{}, nil })
	for i := range 10000 {
		source, err := r.Create(CreateRequest{Service: "app" + strconv.Itoa(i), Config: map[string]any{"path": "app.log"}})
		if err != nil {
			t.Fatal(err)
		}
		r.processFileTailLine(source.ID, "accepted")
	}
	metrics := r.MetricsSnapshot()
	total := 0
	for _, c := range metrics.LinesProcessed {
		total += c.Count
	}
	if len(metrics.LinesProcessed) != 129 || len(metrics.LastSeen) > 129 || len(metrics.LinesRead) > 129 || total != 10000 {
		t.Fatal("unbounded or lost source metrics", total)
	}
}

func TestRootIsolation(t *testing.T) {
	root := t.TempDir()
	outside := filepath.Join(t.TempDir(), "private.log")
	if err := os.WriteFile(outside, []byte("private\n"), 0600); err != nil {
		t.Fatal(err)
	}
	r := NewRegistryWithOptions(func(line, service string) (ProcessResult, error) {
		t.Fatal("read outside root")
		return ProcessResult{}, nil
	}, RegistryOptions{FileRoots: []string{root}})
	if _, err := r.parseFileTailConfig(map[string]any{"path": outside}); err == nil {
		t.Fatal("accepted outside path")
	}
	link := filepath.Join(root, "link")
	cfg, err := r.parseFileTailConfig(map[string]any{"path": link, "start_at": "beginning"})
	if err != nil {
		t.Fatal(err)
	}
	if err = os.Symlink(outside, link); err != nil {
		t.Skip(err)
	}
	if err = r.pollFile(t.Context(), "", cfg, &tailCursor{}); err == nil {
		t.Fatal("followed symlink")
	}
}

func TestShutdownInterruptsReplay(t *testing.T) {
	path := filepath.Join(t.TempDir(), "replay.log")
	if err := os.WriteFile(path, []byte(strings.Repeat("test\n", 10000)), 0600); err != nil {
		t.Fatal(err)
	}
	first := make(chan struct{}, 1)
	r := NewRegistryWithOptions(func(line, service string) (ProcessResult, error) {
		select {
		case first <- struct{}{}:
		default:
		}
		time.Sleep(time.Millisecond)
		return ProcessResult{}, nil
	}, RegistryOptions{FileRoots: []string{filepath.Dir(path)}})
	src, err := r.Create(CreateRequest{Start: true, Config: map[string]any{"path": path, "start_at": "beginning"}})
	if err != nil {
		t.Fatal(err)
	}
	select {
	case <-first:
	case <-time.After(5 * time.Second):
		t.Fatal("worker never started")
	}
	r.Shutdown()
	s, _ := r.Get(src.ID)
	if s.Status != StatusStopped || s.Counters.LinesProcessed >= 10000 {
		t.Fatal(s.Status)
	}
}
