package cmd

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/spf13/cobra"
)

// scanCmd represents the scan command
var scanCmd = &cobra.Command{
	Use:   "scan [path]",
	Short: "Scan directory for environment variable usage",
	Long: `Scans files in a directory tree for environment variable
references and usage patterns. Useful for auditing and finding
where env vars are used across a codebase.`,
	Args: cobra.RangeArgs(0, 1),
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		path := "."
		if len(args) > 0 {
			path = args[0]
		}

		info, err := os.Stat(path)
		if err != nil {
			return fmt.Errorf("path not found: %s", path)
		}

		var results []ScanResult

		if info.IsDir() {
			results, err = scanDirectory(path, cfg)
		} else {
			results, err = scanFile(path, cfg)
		}

		if err != nil {
			return fmt.Errorf("scan failed: %w", err)
		}

		// Output results
		if cmd.Flag("json").Value.String() == "true" {
			data, _ := json.MarshalIndent(results, "", "  ")
			fmt.Println(string(data))
			return nil
		}

		if len(results) == 0 {
			fmt.Println("No environment variable references found")
			return nil
		}

		fmt.Printf("Found %d references:\n\n", len(results))
		for _, r := range results {
			fmt.Printf("[%s] %s:%d\n", r.Type, r.File, r.Line)
			fmt.Printf("  Pattern: %s\n", r.Match)
			if r.Context != "" {
				fmt.Printf("  Context: %s\n", r.Context)
			}
			fmt.Println()
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "scan",
			Target:  path,
			Success: true,
			Details: fmt.Sprintf("found %d references", len(results)),
		})

		return nil
	},
}

type ScanResult struct {
	Type    string `json:"type"`
	File    string `json:"file"`
	Line    int    `json:"line"`
	Match   string `json:"match"`
	Context string `json:"context,omitempty"`
}

// Common patterns for env var usage
var envPatterns = []*regexp.Regexp{
	regexp.MustCompile(`\$\{?([A-Z_][A-Z0-9_]*)\}?`),              // $VAR or ${VAR}
	regexp.MustCompile(`\%([A-Z_][A-Z0-9_]*)\%`),                  // %VAR%
	regexp.MustCompile(`getenv\s*\(\s*["']([^"']+)["']`),          // getenv("VAR")
	regexp.MustCompile(`process\.env\.([A-Z_][A-Z0-9_]*)`),        // Node.js process.env
	regexp.MustCompile(`os\.environ\["([A-Z_][A-Z0-9_]*)"\]`),     // Python os.environ
	regexp.MustCompile(`System\.getenv\s*\(\s*["']([^"']+)["']`), // Java System.getenv
}

func scanDirectory(path string, cfg *config.Config) ([]ScanResult, error) {
	var results []ScanResult

	walkFn := func(filePath string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}

		// Skip common non-code directories
		if info.IsDir() {
			skipDirs := []string{".git", "node_modules", "vendor", "__pycache__", ".venv"}
			for _, skip := range skipDirs {
				if info.Name() == skip {
					return filepath.SkipDir
				}
			}
			return nil
		}

		// Skip binary and non-text files
		ext := filepath.Ext(filePath)
		codeExtensions := []string{".go", ".py", ".js", ".ts", ".java", ".rb", ".php", ".sh", ".yaml", ".yml", ".json", ".toml", ".env", ".properties"}
		isCode := false
		for _, codeExt := range codeExtensions {
			if ext == codeExt {
				isCode = true
				break
			}
		}
		if !isCode {
			return nil
		}

		fileResults, err := scanFile(filePath, cfg)
		if err != nil {
			return nil
		}
		results = append(results, fileResults...)

		return nil
	}

	err := filepath.Walk(path, walkFn)
	return results, err
}

func scanFile(filePath string, cfg *config.Config) ([]ScanResult, error) {
	var results []ScanResult

	file, err := os.Open(filePath)
	if err != nil {
		return nil, err
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	lineNum := 0

	for scanner.Scan() {
		lineNum++
		line := scanner.Text()

		for _, pattern := range envPatterns {
			matches := pattern.FindAllStringSubmatch(line, -1)
			for _, match := range matches {
				if len(match) > 1 {
					result := ScanResult{
						Type:  "reference",
						File:  filePath,
						Line:  lineNum,
						Match: match[0],
					}

					// Add context (surrounding text)
					if len(line) > 80 {
						result.Context = strings.TrimSpace(line[:80]) + "..."
					} else {
						result.Context = strings.TrimSpace(line)
					}

					results = append(results, result)
				}
			}
		}
	}

	return results, nil
}
