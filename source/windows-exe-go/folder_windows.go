package main

import (
	"io/fs"
	"syscall"
)

// FILE_ATTRIBUTE_RECALL_ON_OPEN ו־FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS
const recallAttributes = 0x40000 | 0x400000

// cloudOnly: קובץ של OneDrive שהתוכן שלו עוד לא במחשב. קריאה הייתה מורידה אותו
func cloudOnly(st fs.FileInfo) bool {
	d, ok := st.Sys().(*syscall.Win32FileAttributeData)
	return ok && d.FileAttributes&recallAttributes != 0
}
