//go:build windows

package main

import (
	"os/exec"
	"syscall"
)

// hideConsole: התהליך (Edge הנסתר) נפתח בלי חלון
func hideConsole(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000} // CREATE_NO_WINDOW
}
