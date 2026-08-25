package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// catCmd represents the cat command
var catCmd = &cobra.Command{
	Use:   "cat [envrc file]",
	Short: "Display the contents of an envrc file with all variables expanded",
	Long: `Shows the contents of an .envrc file with all variable
interpolations and includes resolved. Useful for debugging
and understanding what environment variables will be set.`,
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
			loader.WithConfig(cfg),
			loader.WithEncryption(encryption.NewAESEncryptor(cfg.MasterKey)),
			loader.WithMultiEnv(multienv.NewMultiEnv()),
		)

		content, err := os.ReadFile(envrcPath)
		if err != nil {
			return fmt.Errorf("failed to read envrc: %w", err)
		}

		expanded, err := l.ExpandVariables(string(content))
		if err != nil {
			return fmt.Errorf("failed to expand variables: %w", err)
		}

		fmt.Print(expanded)
		return nil
	},
}
