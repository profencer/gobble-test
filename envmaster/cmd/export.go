package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// exportCmd represents the export command
var exportCmd = &cobra.Command{
	Use:   "export [envrc file]",
	Short: "Export environment variables as shell export statements",
	Long: `Outputs environment variables as 'export KEY=value' statements
that can be sourced by a shell. This is the primary integration
mechanism for shell hooks.`,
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

		l := loader.New(
			loader.NewLoader(cfg),
			loader.WithEncryption(encryption.NewAESEncryptor(cfg.MasterKey)),
		)

		vars, err := l.Load(envrcPath)
		if err != nil {
			return fmt.Errorf("failed to load envrc: %w", err)
		}

		// Output export statements
		for key, value := range vars {
			fmt.Printf("export %s=%s\n", key, escapeShellValue(value))
		}

		return nil
	},
}

func escapeShellValue(value string) string {
	// Simple escaping - wrap in single quotes and escape single quotes
 escaped := ""
	for _, c := range value {
		if c == '\'' {
			escaped += "'\\''"
		} else {
			escaped += string(c)
		}
	}
	return "'" + escaped + "'"
}
