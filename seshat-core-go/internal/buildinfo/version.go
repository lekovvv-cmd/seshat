package buildinfo

// Release builds inject these values through the Go linker.
var (
	Version = "0.9.0-dev"
	Commit  = "unknown"
	Built   = "unknown"
)
