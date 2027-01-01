package main

import "testing"

// החלון נוצר ומקבל את ההגדרות. הצגה שלו דורשת אדם
func TestOpenDialog(t *testing.T) {
	for _, folder := range []bool{true, false} {
		if err := inShell(func() error {
			dlg, err := openDialog(folder, "בדיקה")
			if err == nil {
				dlg.call(comRelease)
			}
			return err
		}); err != nil {
			t.Fatal(folder, err)
		}
	}
	if d, err := documentsDir(); err != nil || d == "" {
		t.Fatal(d, err)
	}
}
