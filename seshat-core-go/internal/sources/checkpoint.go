package sources

import (
	"crypto/sha256"
	"fmt"
	"io"
	"maps"
	"os"
)

type Position struct {
	Offset int64
	Digest string
}

func sourceKey(name, path, service string) string {
	return fmt.Sprintf("%x", sha256.Sum256([]byte(name+"\x00"+path+"\x00"+service)))
}

func positionAt(file *os.File, offset int64) (Position, error) {
	h := sha256.New()
	for _, start := range []int64{0, max(0, offset-4096)} {
		if _, err := io.CopyN(h, io.NewSectionReader(file, start, 4096), min(offset, 4096)); err != nil {
			return Position{}, err
		}
	}
	return Position{offset, fmt.Sprintf("%x", h.Sum(nil))}, nil
}

func (r *Registry) Positions() map[string]Position {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return maps.Clone(r.positions)
}

func (r *Registry) remember(key string, pos Position) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.positions[key] = pos
}

func (r *Registry) saved(key string) (Position, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	p, ok := r.positions[key]
	return p, ok
}
