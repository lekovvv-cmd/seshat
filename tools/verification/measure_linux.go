// Measure a single Linux verifier process from a small launcher. Forking the
// CLI directly from the Python driver includes its pre-exec RSS in wait4.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"os"
	"os/exec"
	"syscall"
	"time"
)

func main() {
	if len(os.Args) < 2 {
		log.Fatal("expected a command")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, os.Args[1], os.Args[2:]...)
	cmd.Stderr = os.Stderr
	start := time.Now()
	out, err := cmd.Output()
	wall := time.Since(start)
	var exit *exec.ExitError
	if err != nil && (!errors.As(err, &exit) || exit.ExitCode() != 1) {
		log.Fatal(err)
	}
	state := cmd.ProcessState
	cpu := state.UserTime() + state.SystemTime()
	err = json.NewEncoder(os.Stdout).Encode(struct {
		Report json.RawMessage `json:"report"`
		Status int             `json:"status"`
		WallMS float64         `json:"wallMs"`
		CPUMS  float64         `json:"cpuMs"`
		RSS    int64           `json:"rssKiB"`
	}{out, state.ExitCode(), wall.Seconds() * 1000, cpu.Seconds() * 1000, state.SysUsage().(*syscall.Rusage).Maxrss})
	if err != nil {
		log.Fatal(err)
	}
}
