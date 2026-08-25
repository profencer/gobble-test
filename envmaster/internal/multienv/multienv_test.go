package multienv

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/arseiny/envmaster/internal/env"
)

func TestNewMultiEnv(t *testing.T) {
	m := NewMultiEnv()
	if m == nil {
		t.Fatal("NewMultiEnv() returned nil")
	}
	if m.environments == nil {
		t.Error("environments map should be initialized")
	}
}

func TestMultiEnv_Set(t *testing.T) {
	m := NewMultiEnv()

	m.Set("development", "FOO", "bar")
	m.Set("development", "BAZ", "qux")
	m.Set("production", "FOO", "prod_bar")

	// Check development
	if v, ok := m.Get("development", "FOO"); !ok || v != "bar" {
		t.Errorf("Get(development, FOO) = (%q, %v), want (%q, true)", v, ok, "bar")
	}
	if v, ok := m.Get("development", "BAZ"); !ok || v != "qux" {
		t.Errorf("Get(development, BAZ) = (%q, %v), want (%q, true)", v, ok, "qux")
	}

	// Check production
	if v, ok := m.Get("production", "FOO"); !ok || v != "prod_bar" {
		t.Errorf("Get(production, FOO) = (%q, %v), want (%q, true)", v, ok, "prod_bar")
	}

	// Non-existent
	if v, ok := m.Get("production", "MISSING"); ok || v != "" {
		t.Errorf("Get(production, MISSING) = (%q, %v), want (%q, false)", v, ok, "")
	}
}

func TestMultiEnv_List(t *testing.T) {
	m := NewMultiEnv()

	m.Set("development", "FOO", "bar")
	m.Set("staging", "BAZ", "qux")
	m.Set("production", "QUX", "xyz")

	envs := m.List()

	if len(envs) != 3 {
		t.Errorf("len(List()) = %d, want 3", len(envs))
	}

	found := make(map[string]bool)
	for _, e := range envs {
		found[e] = true
	}

	if !found["development"] || !found["staging"] || !found["production"] {
		t.Error("List() missing expected environments")
	}
}

func TestMultiEnv_Merge(t *testing.T) {
	m := NewMultiEnv()

	base := env.Env{"BASE": "base_value", "SHARED": "base_shared"}
	m.environments["base"] = base

	dev := env.Env{"DEV": "dev_value", "SHARED": "dev_shared"}
	m.environments["development"] = dev

	result := m.Merge(base, "development")

	// Should have BASE from base
	if result["BASE"] != "base_value" {
		t.Errorf("BASE = %q, want %q", result["BASE"], "base_value")
	}

	// Should have DEV from dev
	if result["DEV"] != "dev_value" {
		t.Errorf("DEV = %q, want %q", result["DEV"], "dev_value")
	}

	// Should have dev SHARED (override)
	if result["SHARED"] != "dev_shared" {
		t.Errorf("SHARED = %q, want %q", result["SHARED"], "dev_shared")
	}
}

func TestMultiEnv_Merge_Override(t *testing.T) {
	m := NewMultiEnv()

	// Dev overrides base
	m.Set("development", "DATABASE_URL", "postgresql://localhost:5432/dev")
	m.Set("development", "DEBUG", "true")

	base := env.Env{
		"DATABASE_URL": "postgresql://localhost:5432/prod",
		"DEBUG":        "false",
		"API_KEY":      "shared_key",
	}

	result := m.Merge(base, "development")

	if result["DATABASE_URL"] != "postgresql://localhost:5432/dev" {
		t.Errorf("DATABASE_URL not overridden correctly")
	}
	if result["DEBUG"] != "true" {
		t.Errorf("DEBUG not overridden correctly")
	}
	if result["API_KEY"] != "shared_key" {
		t.Errorf("API_KEY not preserved from base")
	}
}

func TestMultiEnv_Load(t *testing.T) {
	tmpDir := t.TempDir()

	// Create base .env file
	baseContent := `BASE_VAR=base_value
SHARED_VAR=shared_value
`
	if err := os.WriteFile(filepath.Join(tmpDir, ".env"), []byte(baseContent), 0644); err != nil {
		t.Fatalf("Failed to write base .env: %v", err)
	}

	// Create environment-specific file
	devContent := `DEV_VAR=dev_value
SHARED_VAR=dev_shared
`
	if err := os.WriteFile(filepath.Join(tmpDir, ".env.development"), []byte(devContent), 0644); err != nil {
		t.Fatalf("Failed to write .env.development: %v", err)
	}

	m := NewMultiEnv()
	if err := m.Load("development", tmpDir); err != nil {
		t.Fatalf("Load() error = %v", err)
	}

	// Check environments were loaded
	envs := m.List()
	if len(envs) != 2 {
		t.Errorf("len(List()) = %d, want 2", len(envs))
	}

	// Check merged result
	result := m.Merge(env.Env{}, "development")
	if result["BASE_VAR"] != "base_value" {
		t.Errorf("BASE_VAR = %q, want %q", result["BASE_VAR"], "base_value")
	}
	if result["DEV_VAR"] != "dev_value" {
		t.Errorf("DEV_VAR = %q, want %q", result["DEV_VAR"], "dev_value")
	}
	if result["SHARED_VAR"] != "dev_shared" {
		t.Errorf("SHARED_VAR = %q, want %q", result["SHARED_VAR"], "dev_shared")
	}
}

func TestMultiEnv_Save(t *testing.T) {
	tmpDir := t.TempDir()

	e := env.Env{
		"FOO": "bar",
		"BAZ": "qux",
		"MULTI": "hello world",
	}

	m := NewMultiEnv()
	if err := m.Save(tmpDir, "testenv", e); err != nil {
		t.Fatalf("Save() error = %v", err)
	}

	// Verify file was created
	envPath := filepath.Join(tmpDir, ".env.testenv")
	if _, err := os.Stat(envPath); os.IsNotExist(err) {
		t.Error("Environment file was not created")
	}

	// Read and verify content
	content, err := os.ReadFile(envPath)
	if err != nil {
		t.Fatalf("Failed to read saved file: %v", err)
	}

	// Check for our variables
	if !contains(string(content), "FOO=bar") {
		t.Error("Saved content missing FOO=bar")
	}
	if !contains(string(content), "BAZ=qux") {
		t.Error("Saved content missing BAZ=qux")
	}
}

func TestNeedsQuoting(t *testing.T) {
	tests := []struct {
		input    string
		expected bool
	}{
		{"simple", false},
		{"with space", true},
		{"with#hash", true},
		{"with\"quote", true},
		{"with'quote", true},
		{"with$dollar", true},
		{"with=equals", true},
		{"", false},
	}

	for _, tt := range tests {
		result := needsQuoting(tt.input)
		if result != tt.expected {
			t.Errorf("needsQuoting(%q) = %v, want %v", tt.input, result, tt.expected)
		}
	}
}

func TestValidateEnvironment(t *testing.T) {
	tests := []struct {
		name    string
		envName string
		wantErr bool
	}{
		{"valid", "development", false},
		{"valid_with_underscore", "my_env", false},
		{"valid_alphanumeric", "env1", false},
		{"empty", "", true},
		{"with_slash", "env/name", true},
		{"with_backslash", "env\\name", true},
		{"with_colon", "env:name", true},
		{"reserved_base", "base", true},
		{"reserved_default", "default", true},
		{"reserved_all", "all", true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := ValidateEnvironment(tt.envName)
			if (err != nil) != tt.wantErr {
				t.Errorf("ValidateEnvironment(%q) error = %v, wantErr %v", tt.envName, err, tt.wantErr)
			}
		})
	}
}

func TestEnvVarExpansion(t *testing.T) {
	e := env.Env{
		"FOO": "foo_value",
		"BAR": "$FOO",
		"BAZ": "${FOO}_suffix",
	}

	resolver := func(name string) string {
		switch name {
		case "HOME":
			return "/home/user"
		case "USER":
			return "testuser"
		default:
			return ""
		}
	}

	// Add some vars that will be resolved externally
	e["HOME_PATH"] = "$HOME/path"

	result := EnvVarExpansion(e, resolver)

	if result["FOO"] != "foo_value" {
		t.Errorf("FOO = %q, want %q", result["FOO"], "foo_value")
	}
	if result["BAR"] != "foo_value" {
		t.Errorf("BAR = %q, want %q", result["BAR"], "foo_value")
	}
	if result["BAZ"] != "foo_value_suffix" {
		t.Errorf("BAZ = %q, want %q", result["BAZ"], "foo_value_suffix")
	}
	if result["HOME_PATH"] != "/home/user/path" {
		t.Errorf("HOME_PATH = %q, want %q", result["HOME_PATH"], "/home/user/path")
	}
}

func TestDiff(t *testing.T) {
	old := env.Env{
		"A": "1",
		"B": "2",
		"C": "3",
	}
	new := env.Env{
		"B": "2", // unchanged
		"C": "4", // changed
		"D": "5", // added
	}

	added, removed, changed := Diff(old, new)

	// Check added
	if len(added) != 1 || added["D"] != "5" {
		t.Errorf("Added = %v, want {D: 5}", added)
	}

	// Check removed
	if len(removed) != 1 || removed["A"] != "1" {
		t.Errorf("Removed = %v, want {A: 1}", removed)
	}

	// Check changed
	if len(changed) != 1 || changed["C"] != "4" {
		t.Errorf("Changed = %v, want {C: 4}", changed)
	}
}

func contains(s, substr string) bool {
	return len(s) >= len(substr) && (s == substr || len(s) > 0 && containsHelper(s, substr))
}

func containsHelper(s, substr string) bool {
	for i := 0; i <= len(s)-len(substr); i++ {
		if s[i:i+len(substr)] == substr {
			return true
		}
	}
	return false
}
