package cmd

import (
	"fmt"

	"github.com/spf13/cobra"
)

var (
	Version   = "1.0.0"
	Commit    = "dev"
	BuildTime = "now"
)

// versionCmd represents the version command
var versionCmd = &cobra.Command{
	Use:   "version",
	Short: "Print the version number of envmaster",
	Long:  `All software has versions. This is envmaster's.`,
	RunE: func(cmd *cobra.Command, args []string) error {
		fmt.Printf("envmaster version %s\n", Version)
		fmt.Printf("  commit: %s\n", Commit)
		fmt.Printf("  built: %s\n", BuildTime)
		return nil
	},
}
