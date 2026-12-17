package runtimeapi

import (
	"fmt"
	"net/http"
	"time"
)

// Stream only a revision. One notification can cover an entire batch or an
// offline interval. Clients replace their query result instead of appending rows.
func (s *server) changes(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(405)
		return
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Accel-Buffering", "no")
	rc := http.NewResponseController(w)
	last := r.Header.Get("Last-Event-ID")
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	nextBeat := time.Now()
	for {
		revision := s.store.Revision()
		if revision != last || !time.Now().Before(nextBeat) {
			_ = rc.SetWriteDeadline(time.Now().Add(20 * time.Second))
			frame := ": heartbeat\n\n"
			if revision != last {
				frame = fmt.Sprintf("id: %s\ndata: %s\n\n", revision, revision)
				last = revision
			}
			if _, err := fmt.Fprint(w, frame); err != nil {
				return
			}
			if rc.Flush() != nil {
				return
			}
			nextBeat = time.Now().Add(10 * time.Second)
		}
		select {
		case <-r.Context().Done():
			return
		case <-s.stopping:
			return
		case <-ticker.C:
		}
	}
}
