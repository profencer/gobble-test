package multienv

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/arseiny/envmaster/internal/env"
)

// MultiEnv handles multi-environment configuration
type MultiEnv struct {
	environments map[string]env.Env
}

// NewMultiEnv creates a new MultiEnv handler
func NewMultiEnv() *MultiEnv {
	return &MultiEnv{
		environments: make(map[string]env.Env),
	}
}

// Load loads environment-specific configuration
func (m *MultiEnv) Load(envName string, basePath string) error {
	// Load base .env file if exists
	baseEnvPath := filepath.Join(basePath, ".env")
	if _, err := os.Stat(baseEnvPath); err == nil {
		e, err := env.LoadFromFile(baseEnvPath)
		if err == nil {
			m.environments["base"] = e
		}
	}

	// Load environment-specific .env.{env} file
	envPath := filepath.Join(basePath, fmt.Sprintf(".env.%s", envName))
	if _, err := os.Stat(envPath); err == nil {
		e, err := env.LoadFromFile(envPath)
		if err == nil {
			m.environments[envName] = e
		}
	}

	return nil
}

// Merge merges environment-specific values with base values
func (m *MultiEnv) Merge(base env.Env, envName string) env.Env {
	result := base.Clone()

	// Merge base environment
	if baseEnv, ok := m.environments["base"]; ok {
		for k, v := range baseEnv {
			if _, exists := result[k]; !exists {
				result[k] = v
			}
		}
	}

	// Merge environment-specific values
	if envData, ok := m.environments[envName]; ok {
		for k, v := range envData {
			result[k] = v
		}
	}

	return result
}

// Get returns an environment-specific value
func (m *MultiEnv) Get(envName, key string) (string, bool) {
	if envData, ok := m.environments[envName]; ok {
		if v, ok := envData[key]; ok {
			return v, true
		}
	}
	return "", false
}

// Set sets an environment-specific value
func (m *MultiEnv) Set(envName, key, value string) {
	if _, ok := m.environments[envName]; !ok {
		m.environments[envName] = env.New()
	}
	m.environments[envName][key] = value
}

// List returns all available environments
func (m *MultiEnv) List() []string {
	envs := make([]string, 0, len(m.environments))
	for name := range m.environments {
		envs = append(envs, name)
	}
	return envs
}

// Save saves environment configuration to files
func (m *MultiEnv) Save(basePath string, envName string, e env.Env) error {
	envPath := filepath.Join(basePath, fmt.Sprintf(".env.%s", envName))

	// Convert to string
	var lines []string
	for k, v := range e {
		// Quote values that need it
		if needsQuoting(v) {
			v = fmt.Sprintf(`"%s"`, v)
		}
		lines = append(lines, fmt.Sprintf("%s=%s", k, v))
	}

	content := strings.Join(lines, "\n") + "\n"
	return os.WriteFile(envPath, []byte(content), 0644)
}

// needsQuoting checks if a value needs quoting
func needsQuoting(s string) bool {
	if s == "" {
		return false
	}

	// Check for spaces or special characters
	for _, c := range s {
		if c == ' ' || c == '#' || c == '"' || c == '\'' || c == '$' || c == '=' {
			return true
		}
	}

	return false
}

// ValidateEnvironment validates that an environment name is valid
func ValidateEnvironment(name string) error {
	if name == "" {
		return fmt.Errorf("environment name cannot be empty")
	}

	if strings.ContainsAny(name, "/\\:") {
		return fmt.Errorf("environment name contains invalid characters")
	}

	// Common reserved names
	reserved := []string{"base", "default", "all"}
	for _, r := range reserved {
		if name == r {
			return fmt.Errorf("'%s' is a reserved environment name", name)
		}
	}

	return nil
}

// EnvVarExpansion expands environment variables in values
func EnvVarExpansion(e env.Env, resolver func(string) string) env.Env {
	result := env.New()

	for k, v := range e {
		expanded, err := env.ExpandVar(v, resolver)
		if err != nil {
			result[k] = v // Keep original on error
		} else {
			result[k] = expanded
		}
	}

	return result
}

// Diff returns the differences between two environments
func Diff(old, new env.Env) (added, removed, changed map[string]string) {
	added = make(map[string]string)
	removed = make(map[string]string)
	changed = make(map[string]string)

	for k, v := range new {
		if oldVal, exists := old[k]; exists {
			if oldVal != v {
				changed[k] = v
			}
		} else {
			added[k] = v
		}
	}

	for k, v := range old {
		if _, exists := new[k]; !exists {
			removed[k] = v
		}
	}

	return
}
