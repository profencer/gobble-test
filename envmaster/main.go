package main

import (
	"os"

	"github.com/arseiny/envmaster/cmd"
)

func main() {
	// Set up signal handling for graceful shutdown
	setupSignals()

	// Execute the CLI
	cmd.Execute()
}

func setupSignals() {
	// Signal handling can be added here for graceful shutdown
	// This is useful for cleaning up file watchers and connections
}

// init sets up the application
func init() {
	// Ensure required directories exist
	ensureDirectories()
}

func ensureDirectories() {
	// Create cache directory
	home, _ := os.UserHomeDir()
	dirs := []string{
		home + "/.config/envmaster",
		home + "/.config/envmaster/data",
	}

	for _, dir := range dirs {
		os.MkdirAll(dir, 0755)
	}
}
