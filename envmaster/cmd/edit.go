package cmd

import (
	"fmt"
	"os"
	"os/exec"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/arseiny/envmaster/internal/multienv"
	"github.com/spf13/cobra"
)

// editCmd represents the edit command
var editCmd = &cobra.Command{
	Use:   "edit [envrc file]",
	Short: "Open an envrc file in the default editor",
	Long: `Opens an .envrc file in the editor specified by EDITOR
environment variable (defaults to vim). After editing, the
file is automatically validated and reloaded.`,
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

		// Get editor
		editor := os.Getenv("EDITOR")
		if editor == "" {
			editor = "vim"
		}

		// Open editor
		editorCmd := exec.Command(editor, envrcPath)
		editorCmd.Stdin = os.Stdin
		editorCmd.Stdout = os.Stdout
		editorCmd.Stderr = os.Stderr

		if err := editorCmd.Run(); err != nil {
			return fmt.Errorf("failed to open editor: %w", err)
		}

		// Validate after edit
		l := loader.New(
			loader.NewLoader(cfg),
			loader.WithMultiEnv(multienv.NewMultiEnv()),
		)

		if err := l.Validate(envrcPath); err != nil {
			fmt.Fprintf(os.Stderr, "⚠ Validation warning: %v\n", err)
		} else {
			fmt.Printf("✓ %s validated successfully\n", envrcPath)
		}

		return nil
	},
}
