package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// allowCmd represents the allow command
var allowCmd = &cobra.Command{
	Use:   "allow [envrc file]",
	Short: "Authorize an envrc file to load environment variables",
	Long: `Approves an .envrc file for loading. This is a security feature
that requires explicit authorization before any envrc file can
modify your environment.

For enterprise use, this can be combined with policy checks and
audit logging to maintain compliance.`,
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

		// Check if file exists
		if _, err := os.Stat(envrcPath); os.IsNotExist(err) {
			return fmt.Errorf("envrc file not found: %s", envrcPath)
		}

		l := loader.New(
			loader.WithConfig(cfg),
			loader.WithEncryption(encryption.NewAESEncryptor(cfg.MasterKey)),
			loader.WithMultiEnv(multienv.NewMultiEnv()),
		)

		// Allow the file
		if err := l.Allow(envrcPath); err != nil {
			return fmt.Errorf("failed to allow envrc: %w", err)
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:     "allow",
			Target:     envrcPath,
			Success:    true,
			RemoteAddr: "local",
		})

		fmt.Printf("✓ Allowed %s\n", envrcPath)
		return nil
	},
}
