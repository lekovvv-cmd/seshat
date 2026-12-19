package buildinfo

// Release builds inject these values through the Go linker.
var (
	Version = "1.0.0-dev"
	Commit  = "unknown"
	Built   = "unknown"
)
