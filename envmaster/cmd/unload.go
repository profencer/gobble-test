package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// unloadCmd represents the unload command
var unloadCmd = &cobra.Command{
	Use:   "unload",
	Short: "Unload environment variables from current directory",
	Long: `Removes all environment variables that were loaded by envmaster
from the current directory. This is the inverse of the allow/load
operation.`,
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		cwd, err := os.Getwd()
		if err != nil {
			return fmt.Errorf("failed to get current directory: %w", err)
		}

		l := loader.New(loader.NewLoader(cfg))

		vars, err := l.Unload(cwd)
		if err != nil {
			return fmt.Errorf("failed to unload: %w", err)
		}

		// Output unset commands
		for key := range vars {
			fmt.Printf("unset %s\n", key)
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "unload",
			Target:  cwd,
			Success: true,
			Details: fmt.Sprintf("unloaded %d variables", len(vars)),
		})

		return nil
	},
}
