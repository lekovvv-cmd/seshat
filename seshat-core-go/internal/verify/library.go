package verify

import (
	"embed"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schema"
)

//go:embed library/catalog.json library/events.yaml library/incidents/*.json
var bundled embed.FS

type Scenario struct {
	ID       string `json:"id"`
	Stack    string `json:"stack"`
	Kind     string `json:"kind"`
	incident Incident
}

type Library struct {
	Cases        []Scenario
	Schema       schema.EventSchema
	source       string
	schemaSource string
}

func loadAsset(src fs.FS, name string) ([]byte, error) {
	f, err := src.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return readBounded(f)
}

func isAlarm(s Signal) bool {
	return s.Severity == schema.SeverityHigh || s.Severity == schema.SeverityCritical
}

// LoadLibrary reads reviewed inputs independently of the schema under test.
func LoadLibrary(dir, override string) (Library, error) {
	lib := Library{source: "embedded", schemaSource: "library"}
	src, err := fs.Sub(bundled, "library")
	if err != nil {
		return lib, err
	}
	if dir != "" {
		lib.source = "directory"
		root, err := os.OpenRoot(dir)
		if err != nil {
			return lib, err
		}
		defer root.Close()
		src = root.FS()
	}
	data, err := loadAsset(src, "catalog.json")
	if err != nil {
		return lib, err
	}
	if err = decodeJSON(data, "catalog", &lib.Cases); err != nil {
		return lib, err
	}
	if len(lib.Cases) == 0 || len(lib.Cases) > maxScenarios {
		return lib, fmt.Errorf("expected 1 to %d catalog entries", maxScenarios)
	}
	remaining := maxBytes
	seen := map[string]bool{}
	for i := range lib.Cases {
		c := &lib.Cases[i]
		key := strings.ToLower(c.ID)
		if !safeName(c.ID) || !safeName(c.Stack) || seen[key] || (c.Kind != "fault" && c.Kind != "control") {
			return lib, fmt.Errorf("invalid or duplicate catalog entry %d", i+1)
		}
		seen[key] = true
		data, err = loadAsset(src, "incidents/"+c.ID+".json")
		if err != nil {
			return lib, err
		}
		remaining -= len(data)
		if remaining < 0 {
			return lib, fmt.Errorf("library incidents exceed 8 MiB in total")
		}
		if err = decodeJSON(data, "incident", &c.incident); err != nil {
			return lib, fmt.Errorf("%s: %w", c.ID, err)
		}
		if err = c.incident.validate(); err != nil {
			return lib, err
		}
		if c.incident.ID != c.ID {
			return lib, fmt.Errorf("%s: incident id differs from catalog", c.ID)
		}
		alarm := false
		for _, row := range c.incident.Expect {
			alarm = alarm || isAlarm(row.Signal)
		}
		if alarm != (c.Kind == "fault") {
			return lib, fmt.Errorf("%s: only faults must expect a high or critical signal", c.ID)
		}
	}
	if override != "" {
		lib.schemaSource = "override"
		loaded, err := schema.LoadSchemaFromFile(override)
		if err != nil {
			return lib, err
		}
		lib.Schema = loaded.Schema
	} else {
		data, err = loadAsset(src, "events.yaml")
		if err != nil {
			return lib, err
		}
		lib.Schema, err = schema.ParseEventSchemaFromYAML(string(data))
		if err != nil {
			return lib, err
		}
	}
	return lib, validateLabels(lib.Schema)
}

// ExportLibrary creates a new, editable suite and separate candidate recordings.
func ExportLibrary(dir string) error {
	lib, err := LoadLibrary("", "")
	if err != nil {
		return err
	}
	src, err := fs.Sub(bundled, "library")
	if err != nil {
		return err
	}
	if err = os.Mkdir(dir, 0700); err != nil {
		return err
	}
	if err = os.CopyFS(dir, src); err != nil {
		return err
	}
	candidate := filepath.Join(dir, "candidate")
	if err = os.Mkdir(candidate, 0700); err != nil {
		return err
	}
	for _, c := range lib.Cases {
		data := []byte(strings.Join(c.incident.Lines, "\n") + "\n")
		if err = os.WriteFile(filepath.Join(candidate, c.ID+".txt"), data, 0600); err != nil {
			return err
		}
	}
	return nil
}
