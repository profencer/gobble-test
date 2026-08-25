package cmd

import (
	"fmt"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// envCmd represents the env command
var envCmd = &cobra.Command{
	Use:   "env",
	Short: "Print all environment variables in current scope",
	Long: `Shows all environment variables that would be loaded by
envmaster for the current directory, including inherited
variables from parent directories.`,
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		l := loader.New(loader.NewLoader(cfg))

		vars, err := l.GetCurrentEnv()
		if err != nil {
			return fmt.Errorf("failed to get environment: %w", err)
		}

		for key, value := range vars {
			fmt.Printf("%s=%s\n", key, value)
		}

		return nil
	},
}
