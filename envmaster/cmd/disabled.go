package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// disabledCmd represents the disabled command
var disabledCmd = &cobra.Command{
	Use:   "disabled",
	Short: "List all disabled envrc files",
	Long: `Shows all .envrc files that have been denied or blocked.
These files will not be loaded until explicitly allowed again.`,
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		l := loader.New(loader.NewLoader(cfg))

		files, err := l.ListDisabled()
		if err != nil {
			return fmt.Errorf("failed to list disabled files: %w", err)
		}

		if len(files) == 0 {
			fmt.Println("No disabled envrc files")
			return nil
		}

		fmt.Println("Disabled envrc files:")
		for _, f := range files {
			fmt.Printf("  • %s\n", f)
		}

		return nil
	},
}
