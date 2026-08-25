package cmd

import (
	"fmt"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// trustCmd represents the trust command
var trustCmd = &cobra.Command{
	Use:   "trust [envrc file]",
	Short: "Trust an envrc file to load automatically on directory change",
	Long: `Marks an .envrc file as trusted, meaning it will load
automatically without prompting. Use with caution as this
bypasses the normal authorization workflow.`,
	Args: cobra.RangeArgs(0, 1),
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		envrcPath := ".envrc"
		if len(args) > 0 {
			envrcPath = args[0]
		}

		l := loader.New(loader.NewLoader(cfg))

		if err := l.Trust(envrcPath); err != nil {
			return fmt.Errorf("failed to trust envrc: %w", err)
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "trust",
			Target:  envrcPath,
			Success: true,
		})

		fmt.Printf("✓ Trusted %s\n", envrcPath)
		return nil
	},
}
