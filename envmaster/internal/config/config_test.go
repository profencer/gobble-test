package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDefaultConfig(t *testing.T) {
	cfg := DefaultConfig()

	if cfg.EnvMasterDir == "" {
		t.Error("EnvMasterDir should not be empty")
	}
	if cfg.DataDir == "" {
		t.Error("DataDir should not be empty")
	}
	if cfg.RequireAllow != true {
		t.Error("RequireAllow should be true by default")
	}
	if cfg.SearchUp != true {
		t.Error("SearchUp should be true by default")
	}
	if cfg.ID == "" {
		t.Error("ID should be generated")
	}
}

func TestLoadFromFile(t *testing.T) {
	// Create temp directory
	tmpDir := t.TempDir()
	configPath := filepath.Join(tmpDir, "config.toml")

	// Write test config
	content := `
envmaster_dir = "/test/envmaster"
data_dir = "/test/data"
require_allow = false
search_up = false
env = "staging"

[allowed_hosts]
  "localhost"
  "*.example.com"
`
	if err := os.WriteFile(configPath, []byte(content), 0644); err != nil {
		t.Fatalf("Failed to write config: %v", err)
	}

	cfg, err := LoadFromFile(configPath)
	if err != nil {
		t.Fatalf("LoadFromFile() error = %v", err)
	}

	if cfg.EnvMasterDir != "/test/envmaster" {
		t.Errorf("EnvMasterDir = %q, want %q", cfg.EnvMasterDir, "/test/envmaster")
	}
	if cfg.DataDir != "/test/data" {
		t.Errorf("DataDir = %q, want %q", cfg.DataDir, "/test/data")
	}
	if cfg.RequireAllow != false {
		t.Error("RequireAllow should be false")
	}
	if cfg.SearchUp != false {
		t.Error("SearchUp should be false")
	}
	if cfg.Env != "staging" {
		t.Errorf("Env = %q, want %q", cfg.Env, "staging")
	}
	if len(cfg.AllowedHosts) != 2 {
		t.Errorf("len(AllowedHosts) = %d, want 2", len(cfg.AllowedHosts))
	}
}

func TestLoadFromFileNotFound(t *testing.T) {
	_, err := LoadFromFile("/nonexistent/path/config.toml")
	if err == nil {
		t.Error("Expected error for nonexistent file")
	}
}

func TestSave(t *testing.T) {
	tmpDir := t.TempDir()
	configPath := filepath.Join(tmpDir, "config.toml")

	cfg := DefaultConfig()
	cfg.EnvMasterDir = "/custom/path"
	cfg.RequireAllow = false

	if err := cfg.Save(configPath); err != nil {
		t.Fatalf("Save() error = %v", err)
	}

	// Verify the file was created
	if _, err := os.Stat(configPath); os.IsNotExist(err) {
		t.Error("Config file was not created")
	}

	// Load and verify
	loaded, err := LoadFromFile(configPath)
	if err != nil {
		t.Fatalf("Failed to load saved config: %v", err)
	}

	if loaded.EnvMasterDir != "/custom/path" {
		t.Errorf("EnvMasterDir = %q, want %q", loaded.EnvMasterDir, "/custom/path")
	}
	if loaded.RequireAllow != false {
		t.Error("RequireAllow should be false")
	}
}

func TestGetEnvMasterDir(t *testing.T) {
	// Reset global config
	GlobalConfig = nil
	Env = ""

	// Create temp home
	tmpDir := t.TempDir()
	oldHome := os.Getenv("HOME")
	os.Setenv("HOME", tmpDir)
	defer os.Setenv("HOME", oldHome)

	dir, err := GetEnvMasterDir()
	if err != nil {
		t.Fatalf("GetEnvMasterDir() error = %v", err)
	}

	expected := filepath.Join(tmpDir, ".config", "envmaster")
	if dir != expected {
		t.Errorf("GetEnvMasterDir() = %q, want %q", dir, expected)
	}

	// Verify directory was created
	if _, err := os.Stat(dir); os.IsNotExist(err) {
		t.Error("Directory was not created")
	}
}

func TestGetDataDir(t *testing.T) {
	// Reset global config
	GlobalConfig = nil
	Env = ""

	tmpDir := t.TempDir()
	oldHome := os.Getenv("HOME")
	os.Setenv("HOME", tmpDir)
	defer os.Setenv("HOME", oldHome)

	dir, err := GetDataDir()
	if err != nil {
		t.Fatalf("GetDataDir() error = %v", err)
	}

	expected := filepath.Join(tmpDir, ".config", "envmaster", "data")
	if dir != expected {
		t.Errorf("GetDataDir() = %q, want %q", dir, expected)
	}
}

func TestGetEnv(t *testing.T) {
	cfg := &Config{Env: "production"}

	// Without override
	if cfg.GetEnv() != "production" {
		t.Error("GetEnv() should return configured env")
	}

	// With override
	Env = "staging"
	if cfg.GetEnv() != "staging" {
		t.Error("GetEnv() should return global Env override")
	}

	// Cleanup
	Env = ""
}

func TestIsAllowedHost(t *testing.T) {
	cfg := &Config{
		AllowedHosts: []string{"localhost", "*.example.com", "*"},
	}

	tests := []struct {
		host   string
		allowed bool
	}{
		{"localhost", true},
		{"api.example.com", true},
		{"test.example.com", true},
		{"anything", true},
		{"other.com", false},
		{"sub.other.com", false},
	}

	for _, tt := range tests {
		got := cfg.IsAllowedHost(tt.host)
		if got != tt.allowed {
			t.Errorf("IsAllowedHost(%q) = %v, want %v", tt.host, got, tt.allowed)
		}
	}
}

func TestLoad(t *testing.T) {
	// Reset global state
	GlobalConfig = nil
	ConfigFile = ""
	Env = ""

	tmpDir := t.TempDir()
	oldHome := os.Getenv("HOME")
	os.Setenv("HOME", tmpDir)
	defer os.Setenv("HOME", oldHome)

	// Create config directory
	cfgDir := filepath.Join(tmpDir, ".config", "envmaster")
	if err := os.MkdirAll(cfgDir, 0755); err != nil {
		t.Fatalf("Failed to create config dir: %v", err)
	}

	// Without a config file, should use defaults
	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}

	if cfg == nil {
		t.Fatal("Load() returned nil")
	}

	// Calling Load again should return the same instance
	cfg2, err := Load()
	if err != nil {
		t.Fatalf("Load() second call error = %v", err)
	}

	if cfg != cfg2 {
		t.Error("Load() should return cached config")
	}
}

func TestLoadWithConfigFile(t *testing.T) {
	// Reset global state
	GlobalConfig = nil
	Env = ""

	tmpDir := t.TempDir()

	// Create config file
	configPath := filepath.Join(tmpDir, "custom.toml")
	content := `
env = "custom_env"
strict_mode = true
`
	if err := os.WriteFile(configPath, []byte(content), 0644); err != nil {
		t.Fatalf("Failed to write config: %v", err)
	}

	// Set custom config file
	ConfigFile = configPath

	// Load with custom file
	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}

	if cfg.Env != "custom_env" {
		t.Errorf("Env = %q, want %q", cfg.Env, "custom_env")
	}
	if !cfg.StrictMode {
		t.Error("StrictMode should be true")
	}

	// Cleanup
	ConfigFile = ""
	GlobalConfig = nil
}
