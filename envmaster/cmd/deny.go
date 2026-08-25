package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// denyCmd represents the deny command
var denyCmd = &cobra.Command{
	Use:   "deny [envrc file]",
	Short: "Revoke authorization for an envrc file",
	Long: `Removes the authorization for an .envrc file, preventing it
from loading environment variables. Use 'envmaster allow' to
re-authorize later.

In enterprise mode, this can trigger policy enforcement and
security alerts.`,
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

		// Check if it's already denied
		if _, err := os.Stat(envrcPath); os.IsNotExist(err) {
			return fmt.Errorf("envrc file does not exist: %s", envrcPath)
		}

		l := loader.New(
			loader.NewLoader(cfg),
		)

		if err := l.Deny(envrcPath); err != nil {
			return fmt.Errorf("failed to deny envrc: %w", err)
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "deny",
			Target:  envrcPath,
			Success: true,
		})

		fmt.Printf("✓ Denied %s\n", envrcPath)
		return nil
	},
}
