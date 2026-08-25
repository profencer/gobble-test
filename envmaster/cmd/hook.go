package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/spf13/cobra"
)

// hookCmd represents the hook command
var hookCmd = &cobra.Command{
	Use:   "hook [shell]",
	Short: "Generate shell hook configuration",
	Long: `Outputs shell hook code that can be added to your shell
configuration file. Supported shells: bash, zsh, fish, tcsh.`,
	Args: cobra.ExactArgs(1),
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		shell := args[0]
		hook, err := generateHook(shell, cfg)
		if err != nil {
			return fmt.Errorf("unsupported shell: %s", shell)
		}

		fmt.Print(hook)
		return nil
	},
}

func generateHook(shell string, cfg *config.Config) (string, error) {
	binPath, err := os.Executable()
	if err != nil {
		binPath = "envmaster"
	}

	switch shell {
	case "bash":
		return bashHook(binPath, cfg), nil
	case "zsh":
		return zshHook(binPath, cfg), nil
	case "fish":
		return fishHook(binPath, cfg), nil
	default:
		return "", fmt.Errorf("unsupported shell: %s", shell)
	}
}

func bashHook(binPath string, cfg *config.Config) string {
	return fmt.Sprintf(`# envmaster hook for bash
_envmaster_prompt_command() {
    local exit_code=$?
    if command -v envmaster &> /dev/null; then
        eval "$(envmaster export 2>/dev/null)" || true
    fi
    return $exit_code
}
PROMPT_COMMAND="_envmaster_prompt_command${PROMPT_COMMAND:+;$PROMPT_COMMAND}"

# Directory change hook using DEBUG trap
_envmaster_cd() {
    if [[ -f .envrc ]] || [[ -f .env ]]; then
        if [[ -f .envrc ]] && ! envmaster status .envrc 2>/dev/null | grep -q "allowed"; then
            echo "envmaster: .envrc file is not allowed. Run 'envmaster allow' to authorize."
        else
            eval "$(envmaster export 2>/dev/null)" || true
        fi
    fi
}
alias cd='_envmaster_cd && cd'
`, nil)
}

func zshHook(binPath string, cfg *config.Config) string {
	return fmt.Sprintf(`# envmaster hook for zsh
_envmaster_preexec() {
    if [[ -f .envrc ]] || [[ -f .env ]]; then
        if [[ -f .envrc ]] && ! envmaster status .envrc 2>/dev/null | grep -q "allowed"; then
            echo "envmaster: .envrc file is not allowed. Run 'envmaster allow' to authorize."
        else
            eval "$(envmaster export 2>/dev/null)" || true
        fi
    fi
}
autoload -Uz add-zsh-hook
add-zsh-hook preexec _envmaster_preexec
`, nil)
}

func fishHook(binPath string, cfg *config.Config) string {
	return fmt.Sprintf(`# envmaster hook for fish
function _envmaster_prompt --on-variable PWD
    if test -f .envrc -o -f .env
        if test -f .envrc -a "$(envmaster status .envrc 2>/dev/null)" != "allowed"
            echo "envmaster: .envrc file is not allowed. Run 'envmaster allow' to authorize."
        else
            eval (envmaster export 2>/dev/null)
        end
    end
end
`, nil)
}
