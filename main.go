package main

import (
	"fmt"
	"net/http"
)

func healthz(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusCreated)
	fmt.Fprintln(w, "WOOEARKS")
}

func main() {
	http.HandleFunc("/healthz", healthz)
	http.ListenAndServe(":8080", nil)
}
