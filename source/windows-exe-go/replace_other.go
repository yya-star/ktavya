//go:build !windows

package main

import "os"

func replaceDocument(tmp, path, expected string) error {
	return os.Rename(tmp, path)
}
