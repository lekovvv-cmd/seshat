package store

// Seconds, cumulative, with an implicit final +Inf bucket.
var DurationBounds = [...]float64{.001, .005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10, 30}

type DurationHistogram struct {
	Buckets [len(DurationBounds) + 1]uint64
	Sum     float64
}

func (h *DurationHistogram) Observe(ms float64) {
	seconds := ms / 1000
	for i, b := range DurationBounds {
		if seconds <= b {
			h.Buckets[i]++
		}
	}
	h.Buckets[len(DurationBounds)]++
	h.Sum += seconds
}
