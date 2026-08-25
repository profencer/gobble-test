package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// lsCmd represents the ls command
var lsCmd = &cobra.Command{
	Use:   "ls",
	Short: "List all envrc files in the current directory tree",
	Long: `Recursively finds and lists all .envrc files in the current
directory and its subdirectories, showing their authorization
status.`,
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		l := loader.New(loader.NewLoader(cfg))

		cwd, err := os.Getwd()
		if err != nil {
			return fmt.Errorf("failed to get current directory: %w", err)
		}

		files, err := l.FindEnvrcFiles(cwd)
		if err != nil {
			return fmt.Errorf("failed to find envrc files: %w", err)
		}

		if len(files) == 0 {
			fmt.Println("No .envrc files found")
			return nil
		}

		fmt.Println("Found .envrc files:")
		for _, f := range files {
			status := "allowed"
			if !l.IsAllowed(f.Path) {
				status = "denied"
			}
			fmt.Printf("  [%s] %s\n", status, f.Path)
		}

		return nil
	},
}
