package main

import (
	"fmt"
	"net/http"
)

func main() {
	http.HandleFunc("/healthz", healthz)
	fmt.Println("Server starting on :8080")
	http.ListenAndServe(":8080", nil)
}

func healthz(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
	fmt.Fprintln(w, "OK")
}
