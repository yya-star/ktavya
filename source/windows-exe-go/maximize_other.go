//go:build !windows

package main

import "time"

func snapshotWindows() map[uintptr]bool  { return nil }
func maximizeNew(map[uintptr]bool)       {}
func findAppWindow() uintptr             { return 0 }
func focusWindow(uintptr)                {}
func waitAck(string, time.Duration) bool { return false }

func winTitle(uintptr) string { return "" }
