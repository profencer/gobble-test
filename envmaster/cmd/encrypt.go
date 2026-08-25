package cmd

import (
	"bufio"
	"fmt"
	"os"
	"strings"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/encryption"
	"github.com/spf13/cobra"
)

// encryptCmd represents the encrypt command
var encryptCmd = &cobra.Command{
	Use:   "encrypt [file]",
	Short: "Encrypt a file using the master key",
	Long: `Encrypts a file using AES-256-GCM encryption with the configured
master key. The encrypted output is written to stdout or a specified file.

This is useful for encrypting sensitive files like .env files that
contain secrets.`,
	Args: cobra.RangeArgs(0, 1),
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		if cfg.MasterKey == "" {
			return fmt.Errorf("master key not configured. Run 'envmaster config set master_key <key>'")
		}

		encryptor := encryption.NewAESEncryptor(cfg.MasterKey)

		var input []byte
		var errRead error

		if len(args) > 0 {
			input, errRead = os.ReadFile(args[0])
			if errRead != nil {
				return fmt.Errorf("failed to read input file: %w", errRead)
			}
		} else {
			// Read from stdin
			scanner := bufio.NewScanner(os.Stdin)
			var lines []string
			for scanner.Scan() {
				lines = append(lines, scanner.Text())
			}
			if err := scanner.Err(); err != nil {
				return fmt.Errorf("failed to read stdin: %w", err)
			}
			input = []byte(strings.Join(lines, "\n"))
		}

		encrypted, err := encryptor.Encrypt(input)
		if err != nil {
			return fmt.Errorf("encryption failed: %w", err)
		}

		outputPath := cmd.Flag("output").Value.String()
		if outputPath != "" {
			if err := os.WriteFile(outputPath, encrypted, 0600); err != nil {
				return fmt.Errorf("failed to write output file: %w", err)
			}
			fmt.Printf("✓ Encrypted content written to %s\n", outputPath)
		} else {
			fmt.Print(string(encrypted))
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "encrypt",
			Target:  outputPath,
			Success: true,
		})

		return nil
	},
}

// decryptCmd represents the decrypt command
var decryptCmd = &cobra.Command{
	Use:   "decrypt [file]",
	Short: "Decrypt a file encrypted with envmaster",
	Long: `Decrypts a file that was encrypted with envmaster using the
master key. The decrypted content is written to stdout or a specified file.`,
	Args: cobra.RangeArgs(0, 1),
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		if cfg.MasterKey == "" {
			return fmt.Errorf("master key not configured. Run 'envmaster config set master_key <key>'")
		}

		encryptor := encryption.NewAESEncryptor(cfg.MasterKey)

		var input []byte
		var errRead error

		if len(args) > 0 {
			input, errRead = os.ReadFile(args[0])
			if errRead != nil {
				return fmt.Errorf("failed to read input file: %w", errRead)
			}
		} else {
			// Read from stdin
			scanner := bufio.NewScanner(os.Stdin)
			var lines []string
			for scanner.Scan() {
				lines = append(lines, scanner.Text())
			}
			if err := scanner.Err(); err != nil {
				return fmt.Errorf("failed to read stdin: %w", err)
			}
			input = []byte(strings.Join(lines, "\n"))
		}

		decrypted, err := encryptor.Decrypt(input)
		if err != nil {
			return fmt.Errorf("decryption failed: %w", err)
		}

		outputPath := cmd.Flag("output").Value.String()
		if outputPath != "" {
			if err := os.WriteFile(outputPath, decrypted, 0600); err != nil {
				return fmt.Errorf("failed to write output file: %w", err)
			}
			fmt.Printf("✓ Decrypted content written to %s\n", outputPath)
		} else {
			fmt.Print(string(decrypted))
		}

		// Audit the action
		audit.Log(audit.Event{
			Action:  "decrypt",
			Target:  outputPath,
			Success: true,
		})

		return nil
	},
}

func init() {
	encryptCmd.Flags().StringP("output", "o", "", "Output file path")
	decryptCmd.Flags().StringP("output", "o", "", "Output file path")
}
