package audit

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// Event represents an audit log entry
type Event struct {
	Timestamp  int64  `json:"timestamp"`
	Action     string `json:"action"`
	Target     string `json:"target"`
	Success    bool   `json:"success"`
	Details    string `json:"details,omitempty"`
	RemoteAddr string `json:"remote_addr,omitempty"`
	User       string `json:"user,omitempty"`
	Error      string `json:"error,omitempty"`
}

// Filter contains filter criteria for listing events
type Filter struct {
	Limit      int    // Maximum number of events to return
	Start      string // Start timestamp (RFC3339 or unix)
	End        string // End timestamp
	Action     string // Filter by action type
	Target     string // Filter by target
	Success    string // Filter by success ("true" or "false")
	User       string // Filter by user
}

// LogWriter is the interface for writing audit logs
type LogWriter interface {
	Write(Event) error
	Read(Filter) ([]Event, error)
	Clear() error
}

// FileLogWriter writes audit events to a file
type FileLogWriter struct {
	path      string
	file      *os.File
	mu        sync.Mutex
	rotateMu  sync.Mutex
}

// Global audit logger
var (
	globalLogger *FileLogWriter
	initOnce     sync.Once
)

// Init initializes the global audit logger
func Init(path string) error {
	var err error
	initOnce.Do(func() {
		globalLogger, err = NewFileLogWriter(path)
	})
	return err
}

// NewFileLogWriter creates a new file-based audit logger
func NewFileLogWriter(path string) (*FileLogWriter, error) {
	// Ensure directory exists
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create audit directory: %w", err)
	}

	file, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_RDWR, 0640)
	if err != nil {
		return nil, fmt.Errorf("failed to open audit log: %w", err)
	}

	return &FileLogWriter{
		path: path,
		file: file,
	}, nil
}

// Write writes an event to the audit log
func (w *FileLogWriter) Write(event Event) error {
	w.mu.Lock()
	defer w.mu.Unlock()

	if event.Timestamp == 0 {
		event.Timestamp = time.Now().Unix()
	}

	// Add current user if not set
	if event.User == "" {
		if user := os.Getenv("USER"); user != "" {
			event.User = user
		} else {
			event.User = "unknown"
		}
	}

	data, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to marshal event: %w", err)
	}

	// Ensure newline
	if len(data) > 0 && data[len(data)-1] != '\n' {
		data = append(data, '\n')
	}

	if _, err := w.file.Write(data); err != nil {
		return fmt.Errorf("failed to write event: %w", err)
	}

	return nil
}

// Read reads events from the audit log
func (w *FileLogWriter) Read(filter Filter) ([]Event, error) {
	w.mu.Lock()
	defer w.mu.Unlock()

	// Seek to beginning
	if _, err := w.file.Seek(0, 0); err != nil {
		return nil, fmt.Errorf("failed to seek: %w", err)
	}

	var events []Event
	reader := io.TeeReader(w.file, &noopWriter{})

	dec := json.NewDecoder(reader)
	for dec.More() {
		var event Event
		if err := dec.Decode(&event); err != nil {
			// Skip malformed entries
			continue
		}

		// Apply filters
		if filter.Action != "" && event.Action != filter.Action {
			continue
		}
		if filter.Target != "" && event.Target != filter.Target {
			continue
		}
		if filter.User != "" && event.User != filter.User {
			continue
		}
		if filter.Success != "" {
			expected := filter.Success == "true"
			if event.Success != expected {
				continue
			}
		}

		events = append(events, event)
		if filter.Limit > 0 && len(events) >= filter.Limit {
			break
		}
	}

	return events, nil
}

// Clear clears the audit log
func (w *FileLogWriter) Clear() error {
	w.mu.Lock()
	defer w.mu.Unlock()

	// Close and reopen
	if err := w.file.Close(); err != nil {
		return fmt.Errorf("failed to close file: %w", err)
	}

	file, err := os.OpenFile(w.path, os.O_CREATE|os.O_TRUNC|os.O_RDWR, 0640)
	if err != nil {
		return fmt.Errorf("failed to truncate file: %w", err)
	}

	w.file = file
	return nil
}

// Close closes the audit logger
func (w *FileLogWriter) Close() error {
	w.mu.Lock()
	defer w.mu.Unlock()

	if w.file != nil {
		return w.file.Close()
	}
	return nil
}

// Rotate rotates the audit log file
func (w *FileLogWriter) Rotate() error {
	w.rotateMu.Lock()
	defer w.rotateMu.Unlock()

	w.mu.Lock()
	defer w.mu.Unlock()

	// Close current file
	if err := w.file.Close(); err != nil {
		return err
	}

	// Rename current file with timestamp
	timestamp := time.Now().Format("20060102-150405")
	newPath := fmt.Sprintf("%s.%s", w.path, timestamp)
	if err := os.Rename(w.path, newPath); err != nil {
		return fmt.Errorf("failed to rotate log: %w", err)
	}

	// Open new file
	file, err := os.OpenFile(w.path, os.O_CREATE|os.O_APPEND|os.O_RDWR, 0640)
	if err != nil {
		return fmt.Errorf("failed to create new log file: %w", err)
	}

	w.file = file
	return nil
}

// Stats returns statistics about the audit log
func (w *FileLogWriter) Stats() (*Stats, error) {
	events, err := w.Read(Filter{Limit: 100000})
	if err != nil {
		return nil, err
	}

	stats := &Stats{
		TotalEvents: len(events),
	}

	actionCounts := make(map[string]int)
	successCount := 0
	errorCount := 0

	for _, e := range events {
		actionCounts[e.Action]++
		if e.Success {
			successCount++
		} else {
			errorCount++
		}
	}

	stats.ActionCounts = actionCounts
	stats.SuccessCount = successCount
	stats.ErrorCount = errorCount

	return stats, nil
}

// Stats contains audit log statistics
type Stats struct {
	TotalEvents  int            `json:"total_events"`
	ActionCounts map[string]int `json:"action_counts"`
	SuccessCount int            `json:"success_count"`
	ErrorCount   int            `json:"error_count"`
}

// Log logs an event to the global audit logger
func Log(event Event) {
	if globalLogger != nil {
		if err := globalLogger.Write(event); err != nil {
			log.Printf("audit: failed to log event: %v", err)
		}
	}
}

// Close closes the global audit logger
func Close() {
	if globalLogger != nil {
		globalLogger.Close()
	}
}

// List lists audit events using the global logger
func List(filter Filter) ([]Event, error) {
	if globalLogger == nil {
		return []Event{}, nil
	}
	return globalLogger.Read(filter)
}

// Clear clears the global audit log
func Clear() error {
	if globalLogger == nil {
		return nil
	}
	return globalLogger.Clear()
}

// noopWriter is a writer that discards output (for io.TeeReader)
type noopWriter struct{}

func (w *noopWriter) Write(p []byte) (n int, err error) {
	return len(p), nil
}
