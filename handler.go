package main

import (
	"fmt"
	"net/http"
)

// Healthz returns a handler that responds with 200 OK.
// This endpoint is used by load balancers and orchestrators
// to verify that the service is running.
func Healthz() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		fmt.Fprint(w, "OK")
	})
}
