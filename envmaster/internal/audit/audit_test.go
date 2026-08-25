package audit

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestNewFileLogWriter(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	// Verify file was created
	if _, err := os.Stat(auditPath); os.IsNotExist(err) {
		t.Error("Audit log file was not created")
	}
}

func TestFileLogWriter_Write(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	event := Event{
		Action:  "test_action",
		Target:  "/test/path",
		Success: true,
		Details: "test details",
	}

	if err := writer.Write(event); err != nil {
		t.Fatalf("Write() error = %v", err)
	}

	// Verify the event was written
	data, err := os.ReadFile(auditPath)
	if err != nil {
		t.Fatalf("Failed to read audit log: %v", err)
	}

	if len(data) == 0 {
		t.Error("Audit log is empty")
	}

	// Parse the line as JSON
	var written Event
	if err := json.Unmarshal(data[:len(data)-1], &written); err != nil {
		t.Fatalf("Failed to parse audit entry: %v", err)
	}

	if written.Action != event.Action {
		t.Errorf("Action = %q, want %q", written.Action, event.Action)
	}
	if written.Target != event.Target {
		t.Errorf("Target = %q, want %q", written.Target, event.Target)
	}
	if written.Success != event.Success {
		t.Errorf("Success = %v, want %v", written.Success, event.Success)
	}
}

func TestFileLogWriter_Write_Timestamp(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	// Write event without timestamp
	event := Event{
		Action:  "test",
		Target:  "/test",
		Success: true,
	}

	before := time.Now().Unix()
	if err := writer.Write(event); err != nil {
		t.Fatalf("Write() error = %v", err)
	}

	// Read and verify timestamp was set
	data, _ := os.ReadFile(auditPath)
	var written Event
	json.Unmarshal(data[:len(data)-1], &written)

	after := time.Now().Unix()

	if written.Timestamp < before || written.Timestamp > after {
		t.Errorf("Timestamp %d not in range [%d, %d]", written.Timestamp, before, after)
	}
}

func TestFileLogWriter_Write_User(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	// Set a user environment variable
	os.Setenv("USER", "testuser")
	defer os.Unsetenv("USER")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	event := Event{
		Action:  "test",
		Target:  "/test",
		Success: true,
	}

	if err := writer.Write(event); err != nil {
		t.Fatalf("Write() error = %v", err)
	}

	data, _ := os.ReadFile(auditPath)
	var written Event
	json.Unmarshal(data[:len(data)-1], &written)

	if written.User != "testuser" {
		t.Errorf("User = %q, want %q", written.User, "testuser")
	}
}

func TestFileLogWriter_Read(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	// Write multiple events
	events := []Event{
		{Action: "action1", Target: "/target1", Success: true},
		{Action: "action2", Target: "/target2", Success: false},
		{Action: "action3", Target: "/target3", Success: true},
	}

	for _, e := range events {
		writer.Write(e)
	}

	// Read all
	readEvents, err := writer.Read(Filter{})
	if err != nil {
		t.Fatalf("Read() error = %v", err)
	}

	if len(readEvents) != len(events) {
		t.Errorf("len(readEvents) = %d, want %d", len(readEvents), len(events))
	}
}

func TestFileLogWriter_Read_FilterAction(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	// Write events with different actions
	writer.Write(Event{Action: "read", Target: "/test", Success: true})
	writer.Write(Event{Action: "write", Target: "/test", Success: true})
	writer.Write(Event{Action: "read", Target: "/test", Success: true})

	// Filter by action
	readEvents, err := writer.Read(Filter{Action: "read"})
	if err != nil {
		t.Fatalf("Read() error = %v", err)
	}

	if len(readEvents) != 2 {
		t.Errorf("len(readEvents) = %d, want 2", len(readEvents))
	}

	for _, e := range readEvents {
		if e.Action != "read" {
			t.Errorf("Action = %q, want %q", e.Action, "read")
		}
	}
}

func TestFileLogWriter_Read_FilterTarget(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	writer.Write(Event{Action: "test", Target: "/path1", Success: true})
	writer.Write(Event{Action: "test", Target: "/path2", Success: true})
	writer.Write(Event{Action: "test", Target: "/path1", Success: true})

	readEvents, err := writer.Read(Filter{Target: "/path1"})
	if err != nil {
		t.Fatalf("Read() error = %v", err)
	}

	if len(readEvents) != 2 {
		t.Errorf("len(readEvents) = %d, want 2", len(readEvents))
	}
}

func TestFileLogWriter_Read_FilterSuccess(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	writer.Write(Event{Action: "test", Target: "/test", Success: true})
	writer.Write(Event{Action: "test", Target: "/test", Success: false})
	writer.Write(Event{Action: "test", Target: "/test", Success: true})

	readEvents, err := writer.Read(Filter{Success: "true"})
	if err != nil {
		t.Fatalf("Read() error = %v", err)
	}

	if len(readEvents) != 2 {
		t.Errorf("len(readEvents) = %d, want 2", len(readEvents))
	}

	for _, e := range readEvents {
		if !e.Success {
			t.Error("Got event with Success=false when filtering for true")
		}
	}
}

func TestFileLogWriter_Read_Limit(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	// Write 10 events
	for i := 0; i < 10; i++ {
		writer.Write(Event{Action: "test", Target: "/test", Success: true})
	}

	// Read with limit
	readEvents, err := writer.Read(Filter{Limit: 5})
	if err != nil {
		t.Fatalf("Read() error = %v", err)
	}

	if len(readEvents) != 5 {
		t.Errorf("len(readEvents) = %d, want 5", len(readEvents))
	}
}

func TestFileLogWriter_Clear(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}

	// Write some events
	for i := 0; i < 5; i++ {
		writer.Write(Event{Action: "test", Target: "/test", Success: true})
	}

	// Clear
	if err := writer.Clear(); err != nil {
		t.Fatalf("Clear() error = %v", err)
	}

	// File should be empty
	data, _ := os.ReadFile(auditPath)
	if len(data) != 0 {
		t.Errorf("File size after clear = %d, want 0", len(data))
	}

	writer.Close()
}

func TestFileLogWriter_Close(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, _ := NewFileLogWriter(auditPath)

	// Should not error
	if err := writer.Close(); err != nil {
		t.Errorf("Close() error = %v", err)
	}

	// Second close should be fine
	if err := writer.Close(); err != nil {
		t.Errorf("Second Close() error = %v", err)
	}
}

func TestFileLogWriter_Rotate(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	// Write an event
	writer.Write(Event{Action: "test", Target: "/test", Success: true})

	// Rotate
	if err := writer.Rotate(); err != nil {
		t.Fatalf("Rotate() error = %v", err)
	}

	// Main file should be empty
	data, _ := os.ReadFile(auditPath)
	if len(data) != 0 {
		t.Errorf("Main file size after rotate = %d, want 0", len(data))
	}

	// Rotated file should exist
	files, _ := filepath.Glob(auditPath + ".*")
	if len(files) == 0 {
		t.Error("No rotated files found")
	}
}

func TestFileLogWriter_Stats(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	writer, err := NewFileLogWriter(auditPath)
	if err != nil {
		t.Fatalf("NewFileLogWriter() error = %v", err)
	}
	defer writer.Close()

	// Write various events
	writer.Write(Event{Action: "read", Target: "/test", Success: true})
	writer.Write(Event{Action: "read", Target: "/test", Success: true})
	writer.Write(Event{Action: "write", Target: "/test", Success: true})
	writer.Write(Event{Action: "read", Target: "/test", Success: false})

	stats, err := writer.Stats()
	if err != nil {
		t.Fatalf("Stats() error = %v", err)
	}

	if stats.TotalEvents != 4 {
		t.Errorf("TotalEvents = %d, want 4", stats.TotalEvents)
	}
	if stats.SuccessCount != 3 {
		t.Errorf("SuccessCount = %d, want 3", stats.SuccessCount)
	}
	if stats.ErrorCount != 1 {
		t.Errorf("ErrorCount = %d, want 1", stats.ErrorCount)
	}
	if stats.ActionCounts["read"] != 3 {
		t.Errorf("ActionCounts[read] = %d, want 3", stats.ActionCounts["read"])
	}
	if stats.ActionCounts["write"] != 1 {
		t.Errorf("ActionCounts[write] = %d, want 1", stats.ActionCounts["write"])
	}
}

func TestGlobalLogFunctions(t *testing.T) {
	tmpDir := t.TempDir()
	auditPath := filepath.Join(tmpDir, "audit.log")

	// Initialize global logger
	if err := Init(auditPath); err != nil {
		t.Fatalf("Init() error = %v", err)
	}
	defer Close()

	// Log an event
	event := Event{
		Action:  "global_test",
		Target:  "/test",
		Success: true,
	}
	Log(event)

	// Read with global function
	events, err := List(Filter{})
	if err != nil {
		t.Fatalf("List() error = %v", err)
	}

	if len(events) != 1 {
		t.Errorf("len(events) = %d, want 1", len(events))
	}

	if events[0].Action != "global_test" {
		t.Errorf("Action = %q, want %q", events[0].Action, "global_test")
	}

	// Clear
	if err := Clear(); err != nil {
		t.Fatalf("Clear() error = %v", err)
	}

	events, _ = List(Filter{})
	if len(events) != 0 {
		t.Errorf("len(events) after clear = %d, want 0", len(events))
	}
}

func TestLog_NoInit(t *testing.T) {
	// This should not panic
	Log(Event{Action: "test", Target: "/test", Success: true})

	// List should return empty when not initialized
	events, err := List(Filter{})
	if err != nil {
		t.Fatalf("List() error = %v", err)
	}
	if len(events) != 0 {
		t.Errorf("len(events) = %d, want 0", len(events))
	}
}
