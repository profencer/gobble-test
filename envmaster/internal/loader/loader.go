package loader

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/encryption"
	"github.com/arseiny/envmaster/internal/env"
	"github.com/arseiny/envmaster/internal/multienv"
	"github.com/google/uuid"
)

// FileStatus represents the status of an envrc file
type FileStatus string

const (
	StatusAllowed FileStatus = "allowed"
	StatusDenied  FileStatus = "denied"
	StatusUnknown FileStatus = "unknown"
)

// EnvrcFile represents an envrc file and its metadata
type EnvrcFile struct {
	Path        string
	AllowPath   string // Path to .allow file
	Status      FileStatus
	LastAllowed time.Time
	IsTrusted   bool
	IsEncrypted bool
	Variables   []string
}

// Status represents the detailed status of an envrc file
type Status struct {
	Path         string      `json:"path"`
	Allowed      string      `json:"status"`
	LastModified string      `json:"last_modified"`
	Variables    []string    `json:"variables"`
	IsTrusted    bool        `json:"is_trusted"`
	IsEncrypted  bool        `json:"is_encrypted"`
	AllowID      string      `json:"allow_id,omitempty"`
	AllowDate    string      `json:"allow_date,omitempty"`
}

// Loader handles loading and managing envrc files
type Loader struct {
	config     *config.Config
	encryptor  encryption.Encryptor
	multiEnv   *multienv.MultiEnv
}

// Option configures the Loader
type Option func(*Loader)

// WithConfig sets the configuration
func WithConfig(cfg *config.Config) Option {
	return func(l *Loader) {
		l.config = cfg
	}
}

// WithEncryption sets the encryption handler
func WithEncryption(e encryption.Encryptor) Option {
	return func(l *Loader) {
		l.encryptor = e
	}
}

// WithMultiEnv sets the multi-environment handler
func WithMultiEnv(m *multienv.MultiEnv) Option {
	return func(l *Loader) {
		l.multiEnv = m
	}
}

// NewLoader is an alias for New for compatibility
func NewLoader(cfg *config.Config) *Loader {
	return New(WithConfig(cfg))
}

// New creates a new Loader
func New(opts ...Option) *Loader {
	l := &Loader{
		config:   config.DefaultConfig(),
		multiEnv: multienv.NewMultiEnv(),
	}

	for _, opt := range opts {
		opt(l)
	}

	// Load config if not set
	if l.config == nil {
		l.config, _ = config.Load()
	}

	return l
}

// Allow authorizes an envrc file to load
func (l *Loader) Allow(envrcPath string) error {
	allowPath := envrcPath + ".allow"

	// Check if file exists
	if _, err := os.Stat(envrcPath); os.IsNotExist(err) {
		return fmt.Errorf("envrc file not found: %s", envrcPath)
	}

	// Create allow file with metadata
	content := fmt.Sprintf("# envmaster allow file\nid: %s\ndate: %s\npath: %s\n",
		uuid.New().String(),
		time.Now().Format(time.RFC3339),
		envrcPath,
	)

	if err := os.WriteFile(allowPath, []byte(content), 0644); err != nil {
		return fmt.Errorf("failed to create allow file: %w", err)
	}

	return nil
}

// Deny revokes authorization for an envrc file
func (l *Loader) Deny(envrcPath string) error {
	allowPath := envrcPath + ".allow"

	// Check if allow file exists
	if _, err := os.Stat(allowPath); os.IsNotExist(err) {
		// Create a deny marker
		denyPath := envrcPath + ".deny"
		content := fmt.Sprintf("# envmaster deny file\ndate: %s\nreason: explicit deny\n",
			time.Now().Format(time.RFC3339),
		)
		return os.WriteFile(denyPath, []byte(content), 0644)
	}

	// Remove the allow file
	return os.Remove(allowPath)
}

// BlockRecursive blocks all envrc files in a directory tree
func (l *Loader) BlockRecursive(dir string) (int, error) {
	files, err := l.FindEnvrcFiles(dir)
	if err != nil {
		return 0, err
	}

	count := 0
	for _, f := range files {
		if err := l.Deny(f.Path); err == nil {
			count++
		}
	}

	return count, nil
}

// IsAllowed checks if an envrc file is allowed
func (l *Loader) IsAllowed(envrcPath string) bool {
	allowPath := envrcPath + ".allow"
	denyPath := envrcPath + ".deny"

	// Check for explicit deny first
	if _, err := os.Stat(denyPath); err == nil {
		return false
	}

	// Check for allow file
	if _, err := os.Stat(allowPath); err == nil {
		return true
	}

	// Check config for default behavior
	if l.config != nil && l.config.RequireAllow {
		return false
	}

	return true
}

// Trust marks an envrc file as trusted (auto-loads without prompting)
func (l *Loader) Trust(envrcPath string) error {
	// First, allow the file
	if err := l.Allow(envrcPath); err != nil {
		return err
	}

	// Then mark as trusted in the allow file
	allowPath := envrcPath + ".allow"
	content, err := os.ReadFile(allowPath)
	if err != nil {
		return fmt.Errorf("failed to read allow file: %w", err)
	}

	// Add trusted flag
	trustedContent := string(content) + "trusted: true\n"
	return os.WriteFile(allowPath, []byte(trustedContent), 0644)
}

// FindEnvrcFiles finds all envrc files in a directory
func (l *Loader) FindEnvrcFiles(dir string) ([]EnvrcFile, error) {
	var files []EnvrcFile

	err := filepath.Walk(dir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}

		// Skip directories
		if info.IsDir() {
			// Skip hidden directories and common non-project dirs
			name := info.Name()
			if strings.HasPrefix(name, ".") || name == "node_modules" || name == "vendor" || name == "__pycache__" {
				return filepath.SkipDir
			}
			return nil
		}

		// Check for .envrc or .env files
		baseName := filepath.Base(path)
		if baseName == ".envrc" || baseName == ".env" {
			allowPath := path + ".allow"
			status := StatusDenied
			if l.IsAllowed(path) {
				status = StatusAllowed
			}

			files = append(files, EnvrcFile{
				Path:      path,
				AllowPath: allowPath,
				Status:    status,
			})
		}

		return nil
	})

	return files, err
}

// ListDisabled lists all disabled envrc files
func (l *Loader) ListDisabled() ([]string, error) {
	// Get envmaster data directory
	dataDir, err := config.GetDataDir()
	if err != nil {
		return nil, err
	}

	denyDir := filepath.Join(dataDir, "deny")
	files, err := os.ReadDir(denyDir)
	if err != nil {
		if os.IsNotExist(err) {
			return []string{}, nil
		}
		return nil, err
	}

	var result []string
	for _, f := range files {
		if !f.IsDir() {
			result = append(result, filepath.Join(denyDir, f.Name()))
		}
	}

	return result, nil
}

// Load loads environment variables from an envrc file
func (l *Loader) Load(envrcPath string) (env.Env, error) {
	// Check if allowed
	if !l.IsAllowed(envrcPath) {
		return nil, fmt.Errorf("envrc file is not allowed: %s", envrcPath)
	}

	// Read the file
	content, err := os.ReadFile(envrcPath)
	if err != nil {
		return nil, fmt.Errorf("failed to read envrc: %w", err)
	}

	// Check if encrypted
	if l.encryptor != nil && isEncrypted(content) {
		decrypted, err := l.encryptor.Decrypt(content)
		if err != nil {
			return nil, fmt.Errorf("failed to decrypt envrc: %w", err)
		}
		content = decrypted
	}

	// Parse the content
	e, err := env.Parse(string(content))
	if err != nil {
		return nil, fmt.Errorf("failed to parse envrc: %w", err)
	}

	// Apply multi-environment overrides
	if l.multiEnv != nil {
		e = l.multiEnv.Merge(e, l.config.GetEnv())
	}

	// Expand variables
	e, err = e.Expand()
	if err != nil {
		return nil, fmt.Errorf("failed to expand variables: %w", err)
	}

	return e, nil
}

// ExpandVariables expands variables in a string without loading the file
func (l *Loader) ExpandVariables(content string) (string, error) {
	e, err := env.Parse(content)
	if err != nil {
		return "", err
	}

	expanded, err := e.Expand()
	if err != nil {
		return "", err
	}

	return expanded.String(), nil
}

// Validate validates an envrc file
func (l *Loader) Validate(envrcPath string) error {
	// Check if file exists
	if _, err := os.Stat(envrcPath); os.IsNotExist(err) {
		return fmt.Errorf("file not found: %s", envrcPath)
	}

	// Try to load it
	_, err := l.Load(envrcPath)
	return err
}

// GetStatus returns detailed status information about an envrc file
func (l *Loader) GetStatus(envrcPath string) (*Status, error) {
	info, err := os.Stat(envrcPath)
	if err != nil {
		return nil, fmt.Errorf("file not found: %s", envrcPath)
	}

	status := &Status{
		Path:         envrcPath,
		Allowed:      "denied",
		LastModified: info.ModTime().Format(time.RFC3339),
		IsTrusted:    false,
		IsEncrypted:  false,
	}

	if l.IsAllowed(envrcPath) {
		status.Allowed = "allowed"
	}

	// Read allow file for more details
	allowPath := envrcPath + ".allow"
	if allowInfo, err := os.Stat(allowPath); err == nil {
		status.AllowDate = allowInfo.ModTime().Format(time.RFC3339)
	}

	// Try to load to get variable names
	e, err := l.Load(envrcPath)
	if err == nil {
		status.Variables = e.Keys()
	}

	// Check if encrypted
	content, _ := os.ReadFile(envrcPath)
	status.IsEncrypted = isEncrypted(content)

	return status, nil
}

// GetCurrentEnv returns all environment variables in the current scope
func (l *Loader) GetCurrentEnv() (env.Env, error) {
	cwd, err := os.Getwd()
	if err != nil {
		return nil, err
	}

	result := env.New()

	// Search up the directory tree if enabled
	if l.config != nil && l.config.SearchUp {
		// Walk up from current directory
		for {
			envrcPath := filepath.Join(cwd, ".envrc")
			if _, err := os.Stat(envrcPath); err == nil && l.IsAllowed(envrcPath) {
				e, err := l.Load(envrcPath)
				if err == nil {
					result = env.Merge(result, e)
				}
			}

			// Also check .env file
			envPath := filepath.Join(cwd, ".env")
			if _, err := os.Stat(envPath); err == nil {
				e, err := env.LoadFromFile(envPath)
				if err == nil {
					result = env.Merge(result, e)
				}
			}

			parent := filepath.Dir(cwd)
			if parent == cwd {
				break
			}
			cwd = parent
		}
	} else {
		// Just check current directory
		envrcPath := filepath.Join(cwd, ".envrc")
		if _, err := os.Stat(envrcPath); err == nil && l.IsAllowed(envrcPath) {
			e, err := l.Load(envrcPath)
			if err == nil {
				result = e
			}
		}
	}

	return result, nil
}

// Unload unloads environment variables for a directory
func (l *Loader) Unload(dir string) (env.Env, error) {
	// This would need to track what was loaded
	// For now, return empty - a full implementation would track loaded vars
	return env.New(), nil
}

// isEncrypted checks if content appears to be encrypted
func isEncrypted(content []byte) bool {
	// Check for common encrypted patterns
	// GCM encrypted data starts with a 12-byte nonce
	if len(content) > 12 {
		// Basic check: encrypted data is not valid UTF-8 text
		validUTF8 := true
		for i, b := range content {
			if i >= 12 && b < 32 && b != '\n' && b != '\r' && b != '\t' {
				validUTF8 = false
				break
			}
		}
		return !validUTF8
	}
	return false
}
