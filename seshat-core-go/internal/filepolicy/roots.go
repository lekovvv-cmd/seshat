// Package filepolicy maps a configured file to a trusted directory and a local name.
// Callers must still use os.Root for every lookup to prevent symlink escapes.
package filepolicy

import (
	"path/filepath"
	"strings"
)

func Resolve(path string, roots []string) (string, string, bool) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", "", false
	}
	for _, dir := range roots {
		if strings.TrimSpace(dir) == "" {
			continue
		}
		root, err := filepath.Abs(dir)
		if err != nil {
			continue
		}
		rel, err := filepath.Rel(root, abs)
		if err == nil && filepath.IsLocal(rel) && rel != "." {
			return root, rel, true
		}
	}
	return "", "", false
}
