package cmd

import (
	"encoding/json"
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/arseiny/envmaster/internal/multienv"
	"github.com/spf13/cobra"
)

// statusCmd represents the status command
var statusCmd = &cobra.Command{
	Use:   "status [envrc file]",
	Short: "Show the status of an envrc file",
	Long: `Displays detailed status information about an .envrc file,
including whether it's allowed, when it was last modified,
and what variables it defines.`,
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
			loader.WithMultiEnv(multienv.NewMultiEnv()),
		)

		status, err := l.GetStatus(envrcPath)
		if err != nil {
			return fmt.Errorf("failed to get status: %w", err)
		}

		// Output as JSON if requested
		if cmd.Flag("json").Value.String() == "true" {
			data, _ := json.MarshalIndent(status, "", "  ")
			fmt.Println(string(data))
			return nil
		}

		// Human-readable output
		fmt.Printf("File: %s\n", envrcPath)
		fmt.Printf("Status: %s\n", status.Allowed)
		fmt.Printf("Last Modified: %s\n", status.LastModified)
		fmt.Printf("Variables: %d\n", len(status.Variables))
		if len(status.Variables) > 0 {
			fmt.Println("\nDefined variables:")
			for _, v := range status.Variables {
				fmt.Printf("  - %s\n", v)
			}
		}

		return nil
	},
}

func init() {
	statusCmd.Flags().Bool("json", false, "Output as JSON")
}
