package runtimeapi

import (
	"net/http"
	"strconv"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/schemaquality"
	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/store"
)

func (s *server) unknowns(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(405)
		return
	}
	offset, err := strconv.Atoi(r.URL.Query().Get("offset"))
	if (r.URL.Query().Has("offset") && err != nil) || offset < 0 {
		writeSafeError(w, 400, "invalid_offset", "Invalid group offset")
		return
	}
	page, rows, err := s.store.Snapshot(store.Query{Snapshot: r.URL.Query().Get("snapshot")})
	if err != nil {
		writeSafeError(w, 409, "snapshot_expired", err.Error())
		return
	}
	groups := schemaquality.Groups{}
	for _, event := range rows {
		groups.Add(event)
	}
	sorted := groups.Sorted()
	offset = min(len(sorted), offset)
	writeJSON(w, 200, map[string]any{"groups": sorted[offset:min(len(sorted), offset+25)], "count": len(sorted), "snapshot": page.Snapshot})
}
