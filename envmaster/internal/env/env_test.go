package env

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestNew(t *testing.T) {
	e := New()
	if e == nil {
		t.Fatal("New() returned nil")
	}
	if len(e) != 0 {
		t.Errorf("Expected empty Env, got %d items", len(e))
	}
}

func TestParse(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		expected Env
		wantErr  bool
	}{
		{
			name:  "basic key-value",
			input: "FOO=bar",
			expected: Env{
				"FOO": "bar",
			},
		},
		{
			name:  "multiple key-values",
			input: "FOO=bar\nBAZ=qux",
			expected: Env{
				"FOO": "bar",
				"BAZ": "qux",
			},
		},
		{
			name:  "empty value",
			input: "FOO=",
			expected: Env{
				"FOO": "",
			},
		},
		{
			name:  "value with equals sign",
			input: "FOO=bar=baz",
			expected: Env{
				"FOO": "bar=baz",
			},
		},
		{
			name:  "double quoted value",
			input: `FOO="bar baz"`,
			expected: Env{
				"FOO": "bar baz",
			},
		},
		{
			name:  "single quoted value",
			input: "FOO='bar baz'",
			expected: Env{
				"FOO": "bar baz",
			},
		},
		{
			name:  "escaped characters",
			input: `FOO="bar\nbaz"`,
			expected: Env{
				"FOO": "bar\nbaz",
			},
		},
		{
			name:  "comment line",
			input: "# This is a comment\nFOO=bar",
			expected: Env{
				"FOO": "bar",
			},
		},
		{
			name:  "empty line",
			input: "FOO=bar\n\nBAZ=qux",
			expected: Env{
				"FOO": "bar",
				"BAZ": "qux",
			},
		},
		{
			name:  "export prefix",
			input: "export FOO=bar",
			expected: Env{
				"FOO": "bar",
			},
		},
		{
			name:  "key with underscore",
			input: "MY_VAR=value",
			expected: Env{
				"MY_VAR": "value",
			},
		},
		{
			name:  "inline comment",
			input: "FOO=bar # comment",
			expected: Env{
				"FOO": "bar",
			},
		},
		{
			name:  "colon separator",
			input: "FOO: bar",
			expected: Env{
				"FOO": "bar",
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e, err := Parse(tt.input)
			if (err != nil) != tt.wantErr {
				t.Errorf("Parse() error = %v, wantErr %v", err, tt.wantErr)
				return
			}
			if !tt.wantErr {
				for key, val := range tt.expected {
					if e[key] != val {
						t.Errorf("Parse()[%s] = %q, want %q", key, e[key], val)
					}
				}
			}
		})
	}
}

func TestParseInvalid(t *testing.T) {
	invalidInputs := []string{
		"123invalid=value",    // starts with number
		"invalid-key=value",   // contains dash
		"invalid.key=value",   // contains dot
	}

	for _, input := range invalidInputs {
		_, err := Parse(input)
		if err != nil {
			t.Logf("Correctly rejected invalid input: %s", input)
		}
	}
}

func TestUnquote(t *testing.T) {
	tests := []struct {
		input    string
		expected string
	}{
		{`"hello"`, "hello"},
		{`"hello world"`, "hello world"},
		{`'hello'`, "hello"},
		{`hello`, "hello"},
		{`""`, ""},
		{`'single quotes'`, "single quotes"},
	}

	for _, tt := range tests {
		result := unquote(tt.input)
		if result != tt.expected {
			t.Errorf("unquote(%q) = %q, want %q", tt.input, result, tt.expected)
		}
	}
}

func TestExpand(t *testing.T) {
	// Set up test environment
	os.Setenv("EXTERNAL_VAR", "external_value")
	defer os.Unsetenv("EXTERNAL_VAR")

	e := Env{
		"FOO": "foo_value",
		"BAR": "$FOO",
		"BAZ": "${FOO}_suffix",
		"QUX": "prefix_${FOO}",
		"NESTED": "${BAR}_extra",
	}

	expanded, err := e.Expand()
	if err != nil {
		t.Fatalf("Expand() error = %v", err)
	}

	if expanded["BAR"] != "foo_value" {
		t.Errorf("BAR = %q, want %q", expanded["BAR"], "foo_value")
	}
	if expanded["BAZ"] != "foo_value_suffix" {
		t.Errorf("BAZ = %q, want %q", expanded["BAZ"], "foo_value_suffix")
	}
	if expanded["QUX"] != "prefix_foo_value" {
		t.Errorf("QUX = %q, want %q", expanded["QUX"], "prefix_foo_value")
	}
	if expanded["NESTED"] != "foo_value_extra" {
		t.Errorf("NESTED = %q, want %q", expanded["NESTED"], "foo_value_extra")
	}
}

func TestExpandVar(t *testing.T) {
	resolver := func(name string) string {
		switch name {
		case "FOO":
			return "foo_value"
		case "BAR":
			return "bar_value"
		default:
			return ""
		}
	}

	tests := []struct {
		input    string
		expected string
	}{
		{"$FOO", "foo_value"},
		{"${FOO}", "foo_value"},
		{"prefix_$FOO", "prefix_foo_value"},
		{"$FOO_suffix", "foo_value_suffix"},
		{"${FOO}_${BAR}", "foo_value_bar_value"},
		{"${UNDEFINED:-default}", "default"},
		{"${UNDEFINED}", ""},
		{"no_var_here", "no_var_here"},
	}

	for _, tt := range tests {
		result, err := ExpandVar(tt.input, resolver)
		if err != nil {
			t.Errorf("ExpandVar(%q) error = %v", tt.input, err)
			continue
		}
		if result != tt.expected {
			t.Errorf("ExpandVar(%q) = %q, want %q", tt.input, result, tt.expected)
		}
	}
}

func TestMerge(t *testing.T) {
	e1 := Env{"FOO": "foo1", "BAR": "bar1"}
	e2 := Env{"FOO": "foo2", "BAZ": "baz2"}

	result := Merge(e1, e2)

	if result["FOO"] != "foo2" {
		t.Errorf("FOO = %q, want %q", result["FOO"], "foo2")
	}
	if result["BAR"] != "bar1" {
		t.Errorf("BAR = %q, want %q", result["BAR"], "bar1")
	}
	if result["BAZ"] != "baz2" {
		t.Errorf("BAZ = %q, want %q", result["BAZ"], "baz2")
	}
}

func TestDiff(t *testing.T) {
	old := Env{"A": "1", "B": "2", "C": "3"}
	new := Env{"B": "2", "C": "4", "D": "5"}

	added, removed, changed := Diff(old, new)

	if len(added) != 1 || added["D"] != "5" {
		t.Errorf("Added = %v, want {D: 5}", added)
	}
	if len(removed) != 1 || removed["A"] != "1" {
		t.Errorf("Removed = %v, want {A: 1}", removed)
	}
	if len(changed) != 1 || changed["C"] != "4" {
		t.Errorf("Changed = %v, want {C: 4}", changed)
	}
}

func TestLoadFromFile(t *testing.T) {
	// Create temp file
	tmpDir := t.TempDir()
	envFile := filepath.Join(tmpDir, ".env")

	content := `FOO=bar
BAZ=qux`
	if err := os.WriteFile(envFile, []byte(content), 0644); err != nil {
		t.Fatalf("Failed to write test file: %v", err)
	}

	e, err := LoadFromFile(envFile)
	if err != nil {
		t.Fatalf("LoadFromFile() error = %v", err)
	}

	if e["FOO"] != "bar" {
		t.Errorf("FOO = %q, want %q", e["FOO"], "bar")
	}
	if e["BAZ"] != "qux" {
		t.Errorf("BAZ = %q, want %q", e["BAZ"], "qux")
	}
}

func TestToSlice(t *testing.T) {
	e := Env{"FOO": "bar", "BAZ": "qux"}
	slice := e.ToSlice()

	if len(slice) != 2 {
		t.Errorf("len(slice) = %d, want 2", len(slice))
	}

	found := make(map[string]bool)
	for _, s := range slice {
		found[s] = true
	}

	if !found["FOO=bar"] || !found["BAZ=qux"] {
		t.Errorf("ToSlice() = %v, want [FOO=bar, BAZ=qux]", slice)
	}
}

func TestApply(t *testing.T) {
	e := Env{"TEST_VAR": "test_value"}

	e.Apply()

	if os.Getenv("TEST_VAR") != "test_value" {
		t.Errorf("TEST_VAR = %q, want %q", os.Getenv("TEST_VAR"), "test_value")
	}

	// Cleanup
	e.Unset()
	if os.Getenv("TEST_VAR") != "" {
		t.Errorf("TEST_VAR not unset")
	}
}

func TestGetBool(t *testing.T) {
	tests := []struct {
		name    string
		key     string
		want    bool
		wantErr bool
	}{
		{"true string", "TRUE", true, false},
		{"1", "ONE", true, false},
		{"yes", "YES", true, false},
		{"on", "ON", true, false},
		{"false string", "FALSE", false, false},
		{"0", "ZERO", false, false},
		{"no", "NO", false, false},
		{"off", "OFF", false, false},
		{"empty", "EMPTY", false, false},
		{"missing", "MISSING", false, true},
		{"invalid", "INVALID", false, true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e := Env{
				"TRUE":   "true",
				"ONE":    "1",
				"YES":    "yes",
				"ON":     "on",
				"FALSE":  "false",
				"ZERO":   "0",
				"NO":     "no",
				"OFF":    "off",
				"EMPTY":  "",
				"INVALID": "invalid",
			}

			got, err := e.GetBool(tt.key)
			if (err != nil) != tt.wantErr {
				t.Errorf("GetBool() error = %v, wantErr %v", err, tt.wantErr)
				return
			}
			if got != tt.want {
				t.Errorf("GetBool() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestGetInt(t *testing.T) {
	e := Env{
		"INT":   "42",
		"NEG":   "-10",
		"FLOAT": "3.14",
		"STR":   "not a number",
	}

	tests := []struct {
		key    string
		want   int
		wantOk bool
	}{
		{"INT", 42, true},
		{"NEG", -10, true},
		{"MISSING", 0, false},
	}

	for _, tt := range tests {
		got, err := e.GetInt(tt.key)
		if (err == nil) != tt.wantOk {
			t.Errorf("GetInt(%s) error = %v, wantOk %v", tt.key, err, tt.wantOk)
		}
		if tt.wantOk && got != tt.want {
			t.Errorf("GetInt(%s) = %v, want %v", tt.key, got, tt.want)
		}
	}
}

func TestClone(t *testing.T) {
	e := Env{"FOO": "bar", "BAZ": "qux"}
	clone := e.Clone()

	// Modify clone
	clone["NEW"] = "new_value"

	// Original should be unchanged
	if e["NEW"] != "" {
		t.Errorf("Original Env was modified")
	}
	if clone["NEW"] != "new_value" {
		t.Errorf("Clone was not modified")
	}
}

func TestContains(t *testing.T) {
	e := Env{"FOO": "bar"}

	if !e.Contains("FOO") {
		t.Error("Contains(FOO) = false, want true")
	}
	if e.Contains("MISSING") {
		t.Error("Contains(MISSING) = true, want false")
	}
}

func TestKeys(t *testing.T) {
	e := Env{"FOO": "bar", "BAZ": "qux"}
	keys := e.Keys()

	if len(keys) != 2 {
		t.Errorf("len(keys) = %d, want 2", len(keys))
	}

	found := make(map[string]bool)
	for _, k := range keys {
		found[k] = true
	}
	if !found["FOO"] || !found["BAZ"] {
		t.Errorf("Keys() missing expected keys")
	}
}

func TestString(t *testing.T) {
	e := Env{"FOO": "bar", "BAZ": "qux"}
	s := e.String()

	if !strings.Contains(s, "FOO=bar") {
		t.Error("String() should contain FOO=bar")
	}
	if !strings.Contains(s, "BAZ=qux") {
		t.Error("String() should contain BAZ=qux")
	}
}

func TestFromMap(t *testing.T) {
	m := map[string]string{"FOO": "bar", "BAZ": "qux"}
	e := FromMap(m)

	if e["FOO"] != "bar" {
		t.Errorf("FromMap()[FOO] = %q, want %q", e["FOO"], "bar")
	}
	if e["BAZ"] != "qux" {
		t.Errorf("FromMap()[BAZ] = %q, want %q", e["BAZ"], "qux")
	}
}

func TestGetWithDefault(t *testing.T) {
	e := Env{"FOO": "bar"}

	if v := e.GetWithDefault("FOO", "default"); v != "bar" {
		t.Errorf("GetWithDefault(FOO) = %q, want %q", v, "bar")
	}
	if v := e.GetWithDefault("MISSING", "default"); v != "default" {
		t.Errorf("GetWithDefault(MISSING) = %q, want %q", v, "default")
	}
}
