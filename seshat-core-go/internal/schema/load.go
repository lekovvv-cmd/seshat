package schema

import (
	"os"
	"path/filepath"
)

func ResolveProjectRoot() (string, error) {
	candidates := []string{}
	cwd, _ := os.Getwd()
	if cwd != "" {
		current := cwd
		for i := 0; i < 8; i++ {
			candidates = append(candidates, current)
			parent := filepath.Dir(current)
			if parent == current {
				break
			}
			current = parent
		}
	}
	for _, candidate := range candidates {
		if _, err := os.Stat(filepath.Join(candidate, "examples", "events.yaml")); err == nil {
			return candidate, nil
		}
	}
	return "", os.ErrNotExist
}

func DefaultSchemaPath() string {
	root, err := ResolveProjectRoot()
	if err != nil {
		return filepath.Join("..", "examples", "events.yaml")
	}
	return filepath.Join(root, "examples", "events.yaml")
}

func ResolveInputPath(input string) string {
	if input == "" {
		return DefaultSchemaPath()
	}
	if filepath.IsAbs(input) {
		return input
	}
	if _, err := os.Stat(input); err == nil {
		return input
	}
	if root, err := ResolveProjectRoot(); err == nil {
		return filepath.Join(root, input)
	}
	return input
}

func LoadSchemaFromFile(filePath string) (LoadedSchema, error) {
	resolved := ResolveInputPath(filePath)
	raw, err := os.ReadFile(resolved)
	if err != nil {
		return LoadedSchema{}, err
	}
	parsed, err := ParseEventSchemaFromYAML(string(raw))
	if err != nil {
		return LoadedSchema{}, err
	}
	return LoadedSchema{RawYAML: string(raw), Schema: parsed}, nil
}
