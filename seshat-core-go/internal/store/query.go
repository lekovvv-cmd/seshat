package store

import (
	"crypto/rand"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/lekovvv-cmd/seshat/seshat-core-go/internal/classifier"
)

var ErrExpired = errors.New("snapshot expired, refresh to load current history")

type Query struct {
	EventFilters
	Text, Snapshot    string
	Offset            int
	Recent, Ascending bool
	From, Until       time.Time
	Minutes           int
}

type Bin struct {
	Time       int64 `json:"time"`
	Total      int   `json:"total"`
	Classified int   `json:"classified"`
	Unknown    int   `json:"unknown"`
	Redactions int   `json:"redactions"`
}
type ServiceRow struct {
	Name       string `json:"name"`
	Total      int    `json:"total"`
	Classified int    `json:"classified"`
	Unknown    int    `json:"unknown"`
}
type Summary struct {
	Total        int            `json:"total"`
	Classified   int            `json:"classified"`
	Unknown      int            `json:"unknown"`
	UnknownRatio float64        `json:"unknownRatio"`
	Redactions   int            `json:"redactions"`
	Services     []*ServiceRow  `json:"services"`
	TypeCount    int            `json:"typeCount"`
	ByType       map[string]int `json:"byType"`
	BySeverity   map[string]int `json:"bySeverity"`
	Bins         []Bin          `json:"bins"`
	Step         float64        `json:"step"`
	Sparse       bool           `json:"sparse"`
}
type Page struct {
	Events   []classifier.Result `json:"events"`
	Snapshot string              `json:"snapshot"`
	Next     string              `json:"nextCursor,omitempty"`
	Matching int                 `json:"matching"`
	Retained int                 `json:"retained"`
	Evicted  int                 `json:"evicted"`
	Searched int                 `json:"searched"`
	Oldest   string              `json:"oldest,omitempty"`
	Newest   string              `json:"newest,omitempty"`
	Start    int64               `json:"start"`
	End      int64               `json:"end"`
	Summary  Summary             `json:"summary"`
	Services []string            `json:"services"`
	Types    []string            `json:"types"`
}

func generation() string { return rand.Text() }

// A snapshot references insertion positions. Copy only result headers under the
// read lock. Sanitized strings and diagnostics are immutable after ingestion.
func (s *EventStore) Snapshot(q Query) (Page, []classifier.Result, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	upper, now := s.totalProcessed, time.Now().UnixMilli()
	if q.Snapshot != "" {
		epoch, rest, ok := strings.Cut(q.Snapshot, ".")
		if !ok || epoch != s.epoch || len(rest) > 48 {
			return Page{}, nil, ErrExpired
		}
		if _, err := fmt.Sscanf(rest, "%d.%d", &upper, &now); err != nil || rest != fmt.Sprintf("%d.%d", upper, now) || upper < 0 || upper > s.totalProcessed || now <= 0 || now > time.Now().UnixMilli()+60000 {
			return Page{}, nil, ErrExpired
		}
	}
	retained := min(upper, s.retention)
	n := retained
	if q.Recent {
		n = min(500, n)
	}
	if n > 0 && upper-n < s.totalProcessed-len(s.recentEvents) {
		return Page{}, nil, ErrExpired
	}
	p := Page{Snapshot: fmt.Sprintf("%s.%d.%d", s.epoch, upper, now), Retained: retained, Evicted: upper - retained, Searched: n, End: now}
	rows := make([]classifier.Result, n)
	for i := range rows {
		pos := upper - 1 - i
		if q.Ascending {
			pos = upper - n + i
		}
		rows[i] = s.recentEvents[pos%s.retention]
	}
	return p, rows, nil
}

func (q Query) matches(e classifier.Result, t time.Time) bool {
	if q.Service != "" && q.Service != e.Service || q.EventType != "" && q.EventType != e.EventType || q.Severity != "" && q.Severity != string(e.Severity) {
		return false
	}
	if !q.From.IsZero() && t.Before(q.From) || !q.Until.IsZero() && t.After(q.Until) {
		return false
	}
	if q.Text == "" {
		return true
	}
	for _, value := range []string{e.EventType, e.Service, e.Component, string(e.MatchedBy), e.SanitizedLog} {
		if strings.Contains(strings.ToLower(value), q.Text) {
			return true
		}
	}
	return false
}

func (s *EventStore) Query(q Query) (Page, error) {
	p, rows, err := s.Snapshot(q)
	if err != nil {
		return Page{}, err
	}
	if q.Limit <= 0 {
		q.Limit = 100
	}
	q.Limit = min(500, q.Limit)
	q.Text = strings.ToLower(strings.TrimSpace(q.Text))
	p.Events = make([]classifier.Result, 0, min(q.Limit, len(rows)))
	services, types := map[string]bool{}, map[string]bool{}
	times := make([]time.Time, len(rows))
	var earliest, latest time.Time
	for i, e := range rows {
		t, _ := time.Parse(time.RFC3339Nano, e.Timestamp)
		times[i] = t
		if i == 0 || t.Before(earliest) {
			earliest = t
			p.Oldest = e.Timestamp
		}
		if i == 0 || t.After(latest) {
			latest = t
			p.Newest = e.Timestamp
		}
		if !services[e.Service] {
			p.Services = append(p.Services, e.Service)
			services[e.Service] = true
		}
		if !types[e.EventType] {
			p.Types = append(p.Types, e.EventType)
			types[e.EventType] = true
		}
	}
	sort.Strings(p.Services)
	sort.Strings(p.Types)
	if !q.Until.IsZero() {
		p.End = q.Until.UnixMilli()
	}
	if q.Minutes > 0 {
		q.From = time.UnixMilli(p.End - int64(q.Minutes)*60000)
	}
	p.Start = p.End - 60000
	if len(rows) > 0 {
		p.Start = min(p.Start, earliest.UnixMilli())
	}
	if !q.From.IsZero() {
		p.Start = q.From.UnixMilli()
	}
	span := max(int64(1000), p.End-p.Start)
	a := &p.Summary
	a.ByType = map[string]int{}
	a.BySeverity = map[string]int{}
	a.Services = []*ServiceRow{}
	a.Step = float64(span) / 60
	a.Bins = make([]Bin, 60)
	for i := range a.Bins {
		a.Bins[i].Time = p.Start + int64(float64(i)*a.Step)
	}
	groups := map[string]*ServiceRow{}
	populated := 0
	for i, e := range rows {
		t := times[i]
		if !q.matches(e, t) {
			continue
		}
		if a.Total >= q.Offset && len(p.Events) < q.Limit {
			p.Events = append(p.Events, e)
		}
		a.Total++
		a.ByType[e.EventType]++
		a.BySeverity[string(e.Severity)]++
		row := groups[e.Service]
		if row == nil {
			row = &ServiceRow{Name: e.Service}
			groups[e.Service] = row
			a.Services = append(a.Services, row)
		}
		row.Total++
		bin := &a.Bins[max(0, min(59, int(float64(t.UnixMilli()-p.Start)/a.Step)))]
		if bin.Total == 0 {
			populated++
		}
		bin.Total++
		if e.EventType == "UNKNOWN" {
			a.Unknown++
			bin.Unknown++
			row.Unknown++
		} else {
			a.Classified++
			bin.Classified++
			row.Classified++
		}
		if e.Diagnostic != nil {
			for _, field := range e.Diagnostic.Redactions {
				bin.Redactions += field.Count
				a.Redactions += field.Count
			}
		}
	}
	sort.SliceStable(a.Services, func(i, j int) bool { return a.Services[i].Total > a.Services[j].Total })
	a.Sparse = populated < 3
	a.TypeCount = len(a.ByType)
	if a.Total > 0 {
		a.UnknownRatio = float64(a.Unknown) / float64(a.Total)
	}
	p.Matching = a.Total
	if next := q.Offset + len(p.Events); next < a.Total {
		p.Next = fmt.Sprintf("%s:%d", p.Snapshot, next)
	}
	return p, nil
}

func (s *EventStore) Revision() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return fmt.Sprintf("%s.%d", s.epoch, s.totalProcessed)
}
