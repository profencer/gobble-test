package main

import (
	"fmt"
	"net/http"
)

func main() {
	http.HandleFunc("/healthz", healthzHandler)
	fmt.Println("Server starting on :8080")
	http.ListenAndServe(":8080", nil)
}

func healthzHandler(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
	w.Write([]byte("WORKENK"))
}
