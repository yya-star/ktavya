package main

// מחברות: מחיקה של דף היא תמיד אל סל המיחזור, ובכונן שאין בו סל לא מוחקים. קובץ מקושר לא נמחק מכאן.

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

const undoKept = 20

var (
	errNoBin = errors.New("no-bin")    // אין סל מיחזור בכונן הזה, ולכן לא מוחקים
	errStays = errors.New("not moved") // ההעברה לסל בוטלה או נכשלה, והקובץ במקומו
)

// מוחלפת בבדיקות
var recycleFile = recycle

type deletedFile struct {
	token, path, copy string
	at                time.Time
}

func (s *server) notebookTrash(handle notebookHandle) {
	handle("trash", func(q notebookRequest, _ *http.Request) (any, error) {
		p := filepath.Clean(q.Path)
		if !searchable(filepath.Base(p)) || !s.notebookPage(p) {
			return nil, errAccess
		}
		defer s.lockPath(p)()
		if lockedElsewhere(p) {
			return nil, ErrLocked
		}
		token, err := s.trash(p)
		return map[string]string{"token": token}, err
	})
	handle("restore", func(q notebookRequest, _ *http.Request) (any, error) {
		p, err := s.restore(q.Token)
		if err != nil {
			return nil, err
		}
		s.allow(p)
		return placeOf(p), nil
	})
}

// trash מעבירה לסל המיחזור, ושומרת עותק לביטול: את הסל עצמו אי אפשר להחזיר משם אוטומטית
func (s *server) trash(p string) (string, error) {
	dir := filepath.Join(s.data, "undo")
	s.notes.mu.Lock()
	defer s.notes.mu.Unlock()
	if len(s.notes.deleted) == 0 {
		os.RemoveAll(dir) // עותקים מהפעלה קודמת
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	st, err := os.Stat(p)
	if err != nil {
		return "", err
	}
	src, err := os.Open(p)
	if err != nil {
		return "", err
	}
	d := deletedFile{token: randHex(12), path: p, at: st.ModTime()}
	d.copy = filepath.Join(dir, d.token)
	err = writeNew(d.copy, src)
	src.Close()
	if err == nil {
		err = patiently(func() error { return recycleFile(p) })
	}
	if err == nil {
		if _, e := os.Lstat(p); e == nil {
			err = errStays
		}
	}
	if err != nil {
		os.Remove(d.copy)
		return "", err
	}
	s.notes.deleted = append(s.notes.deleted, d)
	if over := len(s.notes.deleted) - undoKept; over > 0 {
		for _, old := range s.notes.deleted[:over] {
			os.Remove(old.copy)
		}
		s.notes.deleted = append([]deletedFile{}, s.notes.deleted[over:]...)
	}
	return d.token, nil
}

// restore מחזירה למקום שממנו נמחק, ואם נוצר שם בינתיים קובץ באותו שם – לצידו
func (s *server) restore(token string) (string, error) {
	s.notes.mu.Lock()
	defer s.notes.mu.Unlock()
	for i, d := range s.notes.deleted {
		if d.token != token {
			continue
		}
		src, err := os.Open(d.copy)
		if err != nil {
			return "", err
		}
		defer src.Close()
		to := filepath.Join(filepath.Dir(d.path), freeName(filepath.Dir(d.path), filepath.Base(d.path)))
		if err := writeNew(to, src); err != nil {
			return "", err
		}
		os.Chtimes(to, d.at, d.at)
		src.Close()
		os.Remove(d.copy)
		s.notes.deleted = append(s.notes.deleted[:i:i], s.notes.deleted[i+1:]...)
		return to, nil
	}
	return "", errNotebook
}
