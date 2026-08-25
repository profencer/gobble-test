package env

import (
	"fmt"
	"os"
	"regexp"
	"strconv"
	"strings"
)

// Env represents a set of environment variables
type Env map[string]string

// New creates a new empty Env
func New() Env {
	return make(Env)
}

// LoadFromFile loads environment variables from a .env style file
func LoadFromFile(path string) (Env, error) {
	content, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read file: %w", err)
	}
	return Parse(string(content))
}

// Parse parses .env format content into Env
func Parse(content string) (Env, error) {
	env := New()

	lines := strings.Split(content, "\n")
	for lineNum, line := range lines {
		// Trim and skip empty lines and comments
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		// Skip export prefix
		line = strings.TrimPrefix(line, "export ")
		line = strings.TrimPrefix(line, "export")

		// Find the first = sign
		idx := strings.Index(line, "=")
		if idx == -1 {
			// Try colon separator
			idx = strings.Index(line, ":")
			if idx == -1 {
				continue // Skip lines without separator
			}
		}

		key := strings.TrimSpace(line[:idx])
		value := strings.TrimSpace(line[idx+1:])

		// Handle quoted values
		value = unquote(value)

		// Handle inline comments (only outside quotes)
		if !strings.Contains(value, "#") {
			// No comment
		} else if (strings.HasPrefix(value, "\"") && !strings.Contains(value[1:], "\"")) ||
			(strings.HasPrefix(value, "'") && !strings.Contains(value[1:], "'")) {
			// Comment inside unclosed quote, ignore
		} else {
			// Remove comment
			parts := strings.SplitN(value, "#", 2)
			value = strings.TrimSpace(parts[0])
		}

		// Skip empty keys
		if key == "" {
			continue
		}

		// Validate key format
		if !isValidKey(key) {
			return nil, fmt.Errorf("invalid environment variable name '%s' at line %d", key, lineNum+1)
		}

		env[key] = value
	}

	return env, nil
}

// unquote removes quotes from a string value
func unquote(s string) string {
	if len(s) < 2 {
		return s
	}

	// Double quoted
	if strings.HasPrefix(s, "\"") && strings.HasSuffix(s, "\"") {
		return expandEscapes(s[1 : len(s)-1])
	}

	// Single quoted
	if strings.HasPrefix(s, "'") && strings.HasSuffix(s, "'") {
		return s[1 : len(s)-1]
	}

	return s
}

// expandEscapes expands escape sequences in a string
func expandEscapes(s string) string {
	var result strings.Builder

	for i := 0; i < len(s); i++ {
		if s[i] == '\\' && i+1 < len(s) {
			switch s[i+1] {
			case 'n':
				result.WriteByte('\n')
				i++
			case 't':
				result.WriteByte('\t')
				i++
			case 'r':
				result.WriteByte('\r')
				i++
			case '\\':
				result.WriteByte('\\')
				i++
			case '"':
				result.WriteByte('"')
				i++
			case '$':
				result.WriteByte('$')
				i++
			default:
				result.WriteByte(s[i])
			}
		} else {
			result.WriteByte(s[i])
		}
	}

	return result.String()
}

// isValidKey checks if a key is a valid environment variable name
func isValidKey(key string) bool {
	if key == "" {
		return false
	}

	// Must start with letter or underscore
	first := key[0]
	if !((first >= 'a' && first <= 'z') || (first >= 'A' && first <= 'Z') || first == '_') {
		return false
	}

	// Rest can be alphanumeric or underscore
	for _, c := range key {
		if !((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_') {
			return false
		}
	}

	return true
}

// Expand expands variable references in all values
func (e Env) Expand() (Env, error) {
	result := make(Env)

	for key, value := range e {
		expanded, err := ExpandVar(value, func(varName string) string {
			if v, ok := e[varName]; ok {
				return v
			}
			if v, ok := os.LookupEnv(varName); ok {
				return v
			}
			return ""
		})
		if err != nil {
			return nil, fmt.Errorf("failed to expand %s: %w", key, err)
		}
		result[key] = expanded
	}

	return result, nil
}

// ExpandVar expands variable references in a string
func ExpandVar(s string, resolver func(string) string) (string, error) {
	// Match ${VAR}, $VAR, or ${VAR:-default}
	re := regexp.MustCompile(`\$\{([^}:]+)(?:::-([^}]*))?\}`)

	result := re.ReplaceAllStringFunc(s, func(match string) string {
		groups := re.FindStringSubmatch(match)
		if len(groups) < 2 {
			return match
		}

		varName := groups[1]
		defaultVal := ""
		if len(groups) > 2 {
			defaultVal = groups[2]
		}

		if value := resolver(varName); value != "" {
			return value
		}
		return defaultVal
	})

	// Also handle $VAR style (not ${VAR})
	re2 := regexp.MustCompile(`\$([A-Z_][A-Z0-9_]*)`)
	result = re2.ReplaceAllStringFunc(result, func(match string) string {
		varName := match[1:]
		if value := resolver(varName); value != "" {
			return value
		}
		return ""
	})

	return result, nil
}

// Merge merges multiple Env objects, with later ones taking precedence
func Merge(envs ...Env) Env {
	result := New()

	for _, env := range envs {
		for k, v := range env {
			result[k] = v
		}
	}

	return result
}

// Diff returns the differences between two Env objects
func Diff(old, new Env) (added, removed, changed map[string]string) {
	added = make(map[string]string)
	removed = make(map[string]string)
	changed = make(map[string]string)

	// Find added and changed
	for k, v := range new {
		if oldVal, exists := old[k]; exists {
			if oldVal != v {
				changed[k] = v
			}
		} else {
			added[k] = v
		}
	}

	// Find removed
	for k, v := range old {
		if _, exists := new[k]; !exists {
			removed[k] = v
		}
	}

	return
}

// ToSlice converts Env to a slice of KEY=value strings
func (e Env) ToSlice() []string {
	result := make([]string, 0, len(e))
	for k, v := range e {
		result = append(result, k+"="+v)
	}
	return result
}

// Apply sets the environment variables in the current process
func (e Env) Apply() {
	for k, v := range e {
		os.Setenv(k, v)
	}
}

// Unset removes environment variables
func (e Env) Unset() {
	for k := range e {
		os.Unsetenv(k)
	}
}

// Contains checks if the Env contains a key
func (e Env) Contains(key string) bool {
	_, exists := e[key]
	return exists
}

// Keys returns all keys in the Env
func (e Env) Keys() []string {
	keys := make([]string, 0, len(e))
	for k := range e {
		keys = append(keys, k)
	}
	return keys
}

// Clone creates a copy of the Env
func (e Env) Clone() Env {
	clone := make(Env, len(e))
	for k, v := range e {
		clone[k] = v
	}
	return clone
}

// String returns a string representation
func (e Env) String() string {
	var b strings.Builder
	for k, v := range e {
		b.WriteString(k)
		b.WriteString("=")
		b.WriteString(v)
		b.WriteString("\n")
	}
	return b.String()
}

// ToMap converts Env to a standard map
func (e Env) ToMap() map[string]string {
	return map[string]string(e)
}

// FromMap creates Env from a standard map
func FromMap(m map[string]string) Env {
	env := New()
	for k, v := range m {
		env[k] = v
	}
	return env
}

// GetBool gets a boolean value
func (e Env) GetBool(key string) (bool, error) {
	val, exists := e[key]
	if !exists {
		return false, fmt.Errorf("key not found: %s", key)
	}

	switch strings.ToLower(val) {
	case "true", "1", "yes", "on":
		return true, nil
	case "false", "0", "no", "off", "":
		return false, nil
	default:
		return false, fmt.Errorf("invalid boolean value: %s", val)
	}
}

// GetInt gets an integer value
func (e Env) GetInt(key string) (int, error) {
	val, exists := e[key]
	if !exists {
		return 0, fmt.Errorf("key not found: %s", key)
	}

	i, err := strconv.Atoi(val)
	if err != nil {
		return 0, fmt.Errorf("invalid integer value: %s", val)
	}

	return i, nil
}

// GetWithDefault gets a value with a default if not found
func (e Env) GetWithDefault(key, defaultVal string) string {
	if val, exists := e[key]; exists {
		return val
	}
	return defaultVal
}
