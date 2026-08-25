package cmd

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// syncCmd represents the sync command
var syncCmd = &cobra.Command{
	Use:   "sync [source] [target]",
	Short: "Synchronize environment variables between directories",
	Long: `Copies environment variable configurations from one directory
to another. Useful for propagating shared configurations across
multiple projects or environments.`,
	Args: cobra.ExactArgs(2),
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		source := args[0]
		target := args[1]

		// Validate paths
		if _, err := os.Stat(source); os.IsNotExist(err) {
			return fmt.Errorf("source directory does not exist: %s", source)
		}
		if _, err := os.Stat(target); os.IsNotExist(err) {
			return fmt.Errorf("target directory does not exist: %s", target)
		}

		l := loader.New(loader.NewLoader(cfg))

		// Find envrc files in source
		sourceFiles, err := l.FindEnvrcFiles(source)
		if err != nil {
			return fmt.Errorf("failed to find source files: %w", err)
		}

		synced := 0
		for _, sf := range sourceFiles {
			relPath, err := filepath.Rel(source, sf.Path)
			if err != nil {
				continue
			}

			targetPath := filepath.Join(target, relPath)

			// Check if target exists
			if _, err := os.Stat(targetPath); err == nil && !cmd.Flag("force").Changed {
				fmt.Printf("Skipping %s (exists, use --force to overwrite)\n", targetPath)
				continue
			}

			// Copy file content
			content, err := os.ReadFile(sf.Path)
			if err != nil {
				continue
			}

			// Ensure target directory exists
			targetDir := filepath.Dir(targetPath)
			if err := os.MkdirAll(targetDir, 0755); err != nil {
				continue
			}

			if err := os.WriteFile(targetPath, content, 0644); err != nil {
				fmt.Fprintf(os.Stderr, "Failed to write %s: %v\n", targetPath, err)
				continue
			}

			// Copy allow status if exists
			sourceAllowPath := sf.Path + ".allow"
			if _, err := os.Stat(sourceAllowPath); err == nil {
				targetAllowPath := targetPath + ".allow"
				allowContent, _ := os.ReadFile(sourceAllowPath)
				os.WriteFile(targetAllowPath, allowContent, 0644)
			}

			synced++
			fmt.Printf("Synced: %s -> %s\n", sf.Path, targetPath)
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "sync",
			Target:  fmt.Sprintf("%s -> %s", source, target),
			Success: true,
			Details: fmt.Sprintf("synced %d files", synced),
		})

		fmt.Printf("\n✓ Synced %d files\n", synced)
		return nil
	},
}

func init() {
	syncCmd.Flags().BoolP("force", "f", false, "Overwrite existing files")
}
