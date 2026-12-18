package verify

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLibraryReplay(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "suite")
	if err := ExportLibrary(dir); err != nil {
		t.Fatal(err)
	}
	if err := ExportLibrary(dir); err == nil {
		t.Fatal("overwrote an existing directory")
	}
	lib, err := LoadLibrary(dir, "")
	if err != nil {
		t.Fatal(err)
	}
	counts := map[string]int{}
	for _, c := range lib.Cases {
		counts[c.Stack+"/"+c.Kind]++
	}
	if len(counts) != 12 {
		t.Fatal(counts)
	}
	for _, stack := range []string{"go", "java", "nginx", "nodejs", "postgresql", "python"} {
		if counts[stack+"/fault"] != 2 || counts[stack+"/control"] != 1 {
			t.Errorf("incomplete coverage: %s", stack)
		}
	}
	for _, candidate := range []string{"", filepath.Join(dir, "candidate")} {
		r, err := Replay(filepath.Join(dir, "incidents"), candidate, lib.Schema)
		if err != nil || !r.Passed || r.Scenarios != 18 {
			t.Fatalf("replay: %v %s", err, r.String())
		}
	}
}

func TestCatalogRejectsInvalidExpectations(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "suite")
	if err := ExportLibrary(dir); err != nil {
		t.Fatal(err)
	}
	for _, body := range []string{
		"[]",
		`[{"id":"go-panic","stack":"go","kind":"control"}]`,
		`[{"id":"go-healthy","stack":"go","kind":"fault"}]`,
		`[{"id":"go-healthy","stack":"go","kind":"control","kind":"control"}]`,
		`[{"id":"go-panic","stack":"go","kind":"fault"},{"id":"go-panic","stack":"go","kind":"fault"}]`,
		`[{"id":"../other","stack":"go","kind":"fault"}]`,
	} {
		if err := os.WriteFile(filepath.Join(dir, "catalog.json"), []byte(body), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := LoadLibrary(dir, ""); err == nil {
			t.Fatalf("accepted %s", body)
		}
	}
}
