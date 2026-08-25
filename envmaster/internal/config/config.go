package config

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/BurntSushi/toml"
	"github.com/google/uuid"
)

// Config represents the global configuration
type Config struct {
	// Paths
	EnvMasterDir string `toml:"envmaster_dir"` // Directory for envmaster files
	DataDir      string `toml:"data_dir"`      // Data storage directory
	AuditLogPath string `toml:"audit_log"`     // Audit log file path

	// Security
	MasterKey      string `toml:"master_key"`       // AES-256 encryption key (base64 or hex)
	RequireAllow   bool   `toml:"require_allow"`   // Require explicit allow for envrc files
	WarnOnDefault  bool   `toml:"warn_on_default"`  // Warn when using default values
	AllowedHosts   []string `toml:"allowed_hosts"` // Hosts allowed for network env vars

	// Environment
	Env        string `toml:"env"`         // Current environment (dev/staging/prod)
	SearchUp   bool   `toml:"search_up"`   // Search parent directories for envrc
	StrictMode bool   `toml:"strict_mode"` // Fail on undefined variables

	// Behavior
	LoadOnEnter   bool `toml:"load_on_enter"`   // Auto-load on directory change
	ShowDiff     bool `toml:"show_diff"`       // Show what changed on load
	Quiet        bool `toml:"quiet"`           // Suppress output
	Verbose      bool `toml:"verbose"`          // Enable verbose logging

	// Enterprise
	EnterpriseMode bool   `toml:"enterprise_mode"` // Enable enterprise features
	PolicyEndpoint string `toml:"policy_endpoint"` // Policy server URL
	AuditRetention int    `toml:"audit_retention"` // Days to retain audit logs

	// Internal
	Version string `toml:"version"`
	ID      string `toml:"id"` // Unique instance ID
}

// ConfigFile is the global config file path (can be set via flag)
var ConfigFile string

// Env is the current environment (can be set via flag)
var Env string

// GlobalConfig holds the parsed configuration
var GlobalConfig *Config

// DefaultConfig returns a new config with sensible defaults
func DefaultConfig() *Config {
	home, _ := os.UserHomeDir()
	envMasterDir := filepath.Join(home, ".config", "envmaster")

	return &Config{
		EnvMasterDir:   envMasterDir,
		DataDir:        filepath.Join(envMasterDir, "data"),
		AuditLogPath:   filepath.Join(envMasterDir, "audit.log"),
		RequireAllow:   true,
		WarnOnDefault:  true,
		SearchUp:       true,
		StrictMode:     false,
		LoadOnEnter:    true,
		ShowDiff:       true,
		Quiet:          false,
		Verbose:        false,
		EnterpriseMode: false,
		AuditRetention: 90,
		Version:        "1.0.0",
		ID:             uuid.New().String(),
	}
}

// Load loads configuration from file
func Load() (*Config, error) {
	if GlobalConfig != nil {
		return GlobalConfig, nil
	}

	cfg := DefaultConfig()

	// Try to load from default location
	configPaths := []string{
		filepath.Join(cfg.EnvMasterDir, "config.toml"),
		filepath.Join(os.Getenv("HOME"), ".envmaster", "config.toml"),
	}

	if ConfigFile != "" {
		configPaths = []string{ConfigFile}
	}

	for _, path := range configPaths {
		if _, err := os.Stat(path); err == nil {
			if _, err := toml.DecodeFile(path, cfg); err != nil {
				return nil, fmt.Errorf("failed to parse config: %w", err)
			}
			GlobalConfig = cfg
			return cfg, nil
		}
	}

	// No config found, use defaults
	GlobalConfig = cfg
	return cfg, nil
}

// LoadFromFile loads configuration from a specific file
func LoadFromFile(path string) (*Config, error) {
	cfg := DefaultConfig()

	if _, err := os.Stat(path); os.IsNotExist(err) {
		return nil, fmt.Errorf("config file not found: %s", path)
	}

	if _, err := toml.DecodeFile(path, cfg); err != nil {
		return nil, fmt.Errorf("failed to parse config: %w", err)
	}

	return cfg, nil
}

// Save saves configuration to file
func (c *Config) Save(path string) error {
	// Ensure directory exists
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return fmt.Errorf("failed to create config directory: %w", err)
	}

	file, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		return fmt.Errorf("failed to open config file: %w", err)
	}
	defer file.Close()

	return toml.NewEncoder(file).Encode(c)
}

// GetEnvMasterDir returns the envmaster directory, creating it if necessary
func GetEnvMasterDir() (string, error) {
	cfg, err := Load()
	if err != nil {
		return "", err
	}

	if err := os.MkdirAll(cfg.EnvMasterDir, 0755); err != nil {
		return "", fmt.Errorf("failed to create envmaster directory: %w", err)
	}

	return cfg.EnvMasterDir, nil
}

// GetDataDir returns the data directory, creating it if necessary
func GetDataDir() (string, error) {
	cfg, err := Load()
	if err != nil {
		return "", err
	}

	if err := os.MkdirAll(cfg.DataDir, 0755); err != nil {
		return "", fmt.Errorf("failed to create data directory: %w", err)
	}

	return cfg.DataDir, nil
}

// GetAuditLogPath returns the audit log path
func GetAuditLogPath() string {
	cfg, err := Load()
	if err != nil {
		return filepath.Join(os.Getenv("HOME"), ".envmaster", "audit.log")
	}
	return cfg.AuditLogPath
}

// GetEnv returns the current environment
func (c *Config) GetEnv() string {
	if Env != "" {
		return Env
	}
	return c.Env
}

// IsAllowedHost checks if a host is in the allowed hosts list
func (c *Config) IsAllowedHost(host string) bool {
	for _, allowed := range c.AllowedHosts {
		if allowed == host || allowed == "*" {
			return true
		}
	}
	return false
}
