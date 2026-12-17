package runtimeapi

import (
	"encoding/json"
	"errors"
	"maps"
	"os"
	"path/filepath"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/redaction"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/sources"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

type checkpoint struct {
	Format    int
	Events    []classifier.Result
	Positions map[string]sources.Position
}

func restore(path string, events *store.EventStore) (map[string]sources.Position, error) {
	if path == "" {
		return nil, nil
	}
	raw, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return map[string]sources.Position{}, nil
	}
	if err != nil {
		return nil, err
	}
	var c checkpoint
	if json.Unmarshal(raw, &c) != nil || c.Format != 1 || c.Positions == nil || c.Events == nil {
		return nil, errors.New("invalid or unsupported checkpoint")
	}
	for _, p := range c.Positions {
		if p.Offset < 0 || len(p.Digest) != 64 {
			return nil, errors.New("invalid source position")
		}
	}
	for _, e := range c.Events {
		if e.ID == "" || e.Timestamp == "" || e.EventType == "" {
			return nil, errors.New("invalid checkpoint event")
		}
		counts := redaction.Counts{}
		if e.Diagnostic != nil {
			for _, v := range e.Diagnostic.Redactions {
				switch v.FieldType {
				case "email":
					counts.Email = v.Count
				case "ip":
					counts.IP = v.Count
				case "uuid":
					counts.UUID = v.Count
				case "id":
					counts.ID = v.Count
				case "secret":
					counts.Secret = v.Count
				case "token":
					counts.Token = v.Count
				}
			}
		}
		events.RecordEvent(e, counts)
	}
	return c.Positions, nil
}

// ServeResolved is the only checkpoint writer. Capture positions first so a
// concurrent file batch can be replayed, never skipped by a newer offset.
func (h *runtimeHandler) save() error {
	if h.path == "" {
		return nil
	}
	positions := h.registry.Positions()
	revision := h.events.Revision()
	if revision == h.lastRevision && maps.Equal(positions, h.lastPositions) {
		return nil
	}
	_, rows, err := h.events.Snapshot(store.Query{Ascending: true})
	if err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(h.path), ".seshat-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	err = json.NewEncoder(tmp).Encode(checkpoint{1, rows, positions})
	if err == nil {
		err = tmp.Sync()
	}
	if closeErr := tmp.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	if err = os.Rename(tmp.Name(), h.path); err != nil {
		return err
	}
	h.lastRevision = revision
	h.lastPositions = positions
	return nil
}
