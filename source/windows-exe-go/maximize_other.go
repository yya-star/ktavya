//go:build !windows

package main

func snapshotWindows() map[uintptr]bool { return nil }
func maximizeNew(map[uintptr]bool)      {}
