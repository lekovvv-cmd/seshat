package main

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"io"
	"os"
	"path/filepath"
	"testing"
)

func TestArchiveModes(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "example")
	if err := os.Mkdir(dir, 0700); err != nil {
		t.Fatal(err)
	}
	files := map[string]int64{"seshat": 0755, "install.sh": 0755, "rollback.sh": 0755, "events.yaml": 0644}
	for name := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(name), 0600); err != nil {
			t.Fatal(err)
		}
	}
	var buf bytes.Buffer
	if err := pack(dir, &buf); err != nil {
		t.Fatal(err)
	}
	gz, err := gzip.NewReader(&buf)
	if err != nil {
		t.Fatal(err)
	}
	defer gz.Close()
	tr := tar.NewReader(gz)
	for {
		header, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		name := filepath.Base(header.Name)
		data, err := io.ReadAll(tr)
		if err != nil || header.Name != "example/"+name || header.Mode != files[name] || string(data) != name {
			t.Fatalf("bad entry %+v", header)
		}
		delete(files, name)
	}
	if len(files) != 0 {
		t.Fatal("missing files", files)
	}
}
