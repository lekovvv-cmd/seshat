// Package the same executable modes on Windows and Unix build hosts.
package main

import (
	"archive/tar"
	"compress/gzip"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"
)

func pack(dir string, dest io.Writer) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}
	gz := gzip.NewWriter(dest)
	tw := tar.NewWriter(gz)
	for _, item := range entries {
		if !item.Type().IsRegular() {
			return fmt.Errorf("unexpected package entry %q", item.Name())
		}
		name := item.Name()
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return err
		}
		mode := int64(0644)
		switch name {
		case "seshat", "seshat.exe", "install.sh", "rollback.sh":
			mode = 0755
		}
		header := tar.Header{Name: filepath.Base(dir) + "/" + name, Typeflag: tar.TypeReg, Mode: mode,
			Size: int64(len(data)), ModTime: time.Unix(0, 0), Format: tar.FormatUSTAR}
		if err := tw.WriteHeader(&header); err != nil {
			return err
		}
		if _, err := tw.Write(data); err != nil {
			return err
		}
	}
	if err := tw.Close(); err != nil {
		return err
	}
	return gz.Close()
}

func main() {
	if len(os.Args) != 3 {
		panic("expected input directory and output archive")
	}
	out, err := os.Create(os.Args[2])
	if err != nil {
		panic(err)
	}
	err = pack(os.Args[1], out)
	closeErr := out.Close()
	if err != nil {
		panic(err)
	}
	if closeErr != nil {
		panic(closeErr)
	}
}
