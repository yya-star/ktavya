//go:build windows

package main

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestReplaceDocument(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "חיבור.ktav")
	sum := sha256.Sum256([]byte("old"))
	expected := hex.EncodeToString(sum[:])
	if err := os.WriteFile(path, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := saveDocument(path, []byte("new"), expected); err != nil {
		t.Fatal(err)
	}
	files, _ := os.ReadDir(dir)
	if len(files) != 1 || verifyExpected(path, expected) == nil {
		t.Fatal("unexpected ordinary save result")
	}
	if err := saveDocument(path, []byte("ignored"), expected); err != errChanged {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	calls := 0
	err := writeWithCheck(path, []byte("new"), func() error { return verifyExpected(path, expected) }, func(tmp, dest string) error {
		calls++
		if err := os.WriteFile(dest, []byte("external"), 0600); err != nil {
			t.Fatal(err)
		}
		return replaceDocument(tmp, dest, expected)
	})
	conflict, ok := err.(*recoveryError)
	if !ok || calls != 1 {
		t.Fatalf("missed conflict or retried: %v (%d)", err, calls)
	}
	saved, _ := os.ReadFile(path)
	previous, _ := os.ReadFile(conflict.backup)
	if string(saved) != "new" || string(previous) != "external" {
		t.Fatal("lost one side of conflict")
	}
}

func TestRemoveEmptyWaits(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "זמנית")
	p := filepath.Join(dir, "x")
	if err := os.Mkdir(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte("x"), 0600); err != nil {
		t.Fatal(err)
	}
	go func() {
		time.Sleep(100 * time.Millisecond)
		os.Remove(p)
	}()
	removeEmpty(dir)
	if _, err := os.Lstat(dir); !os.IsNotExist(err) {
		t.Fatal("the folder was left behind", err)
	}
}
