package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/spf13/cobra"
)

// blockCmd represents the block command
var blockCmd = &cobra.Command{
	Use:   "block [directory]",
	Short: "Block all envrc files in a directory and its subdirectories",
	Long: `Recursively blocks all .envrc files within a directory tree.
This is useful for temporarily disabling environment loading
across an entire project or subtree.`,
	Args: cobra.ExactArgs(1),
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		dir := args[0]
		info, err := os.Stat(dir)
		if err != nil {
			return fmt.Errorf("directory not found: %s", dir)
		}
		if !info.IsDir() {
			return fmt.Errorf("not a directory: %s", dir)
		}

		l := loader.New(
			loader.WithConfig(cfg),
			loader.WithEncryption(encryption.NewAESEncryptor(cfg.MasterKey)),
			loader.WithMultiEnv(multienv.NewMultiEnv()),
		)

		count, err := l.BlockRecursive(dir)
		if err != nil {
			return fmt.Errorf("failed to block envrc files: %w", err)
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "block_recursive",
			Target:  dir,
			Success: true,
			Details: fmt.Sprintf("blocked %d files", count),
		})

		fmt.Printf("✓ Blocked %d envrc files in %s\n", count, dir)
		return nil
	},
}
