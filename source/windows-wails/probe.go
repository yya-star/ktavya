//go:build probe && !windows

package main

import (
	"bufio"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

func main() {
	d, err := os.MkdirTemp("", "ktavya-probe")
	if err != nil {
		panic(err)
	}
	defer os.RemoveAll(d)
	h := &host{server: newServer(d, d)}
	l, err := h.listen()
	if err != nil {
		panic(err)
	}
	writeFontList(d)
	h.clientUp()
	stop := make(chan struct{})
	h.closing = func() { close(stop) }
	h.picker = func(kind, name string) (string, error) {
		if kind == "open" {
			return filepath.Join(d, "בדיקה.ktav"), nil
		}
		return filepath.Join(d, "בדיקה"+kind), nil
	}
	mux := h.assets()
	srv := http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go srv.Serve(l)
	query := ""
	if len(os.Args) > 1 {
		query = "open=" + h.addPending(os.Args[1], false)
	}
	fmt.Println(h.appURL(query))
	go func() {
		in := bufio.NewScanner(os.Stdin)
		for in.Scan() {
			if p := in.Text(); p != "" && documentPath(p) {
				id := h.addPending(p, false)
				if id != "" {
					h.deliver(id, false, 10*time.Second)
				}
			}
		}
	}()
	<-stop
	srv.Close()
}
