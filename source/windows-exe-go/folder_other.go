//go:build !windows

package main

import "io/fs"

func cloudOnly(fs.FileInfo) bool { return false }
