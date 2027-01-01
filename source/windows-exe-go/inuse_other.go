//go:build !windows

package main

import (
	"io"
	"os"
)

// נעילה של קובץ פתוח קיימת רק ב־Windows
func lockedElsewhere(string) bool                { return false }
func markHeld(string) bool                       { return false }
func holdMark(string, []byte) (io.Closer, error) { return nil, nil }
func readShared(p string) ([]byte, error)        { return os.ReadFile(p) }
