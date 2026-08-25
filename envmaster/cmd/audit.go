package cmd

import (
	"encoding/json"
	"fmt"
	"os"
	"time"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/spf13/cobra"
)

// auditCmd represents the audit command
var auditCmd = &cobra.Command{
	Use:   "audit [command]",
	Short: "Audit log management commands",
	Long:  `Commands for viewing and managing the audit log.`,
}

var auditListCmd = &cobra.Command{
	Use:   "list",
	Short: "List audit log entries",
	Long:  `Shows recent audit log entries with filtering options.`,
	RunE: func(cmd *cobra.Command, args []string) error {
		cfg, err := loadConfig()
		if err != nil {
			return err
		}

		entries, err := audit.List(audit.Filter{
			Limit:   50,
			Start:   cmd.Flag("since").Value.String(),
			Action:   cmd.Flag("action").Value.String(),
			Target:   cmd.Flag("target").Value.String(),
			Success:  cmd.Flag("success").Value.String(),
		})
		if err != nil {
			return fmt.Errorf("failed to list audit entries: %w", err)
		}

		if cmd.Flag("json").Value.String() == "true" {
			data, _ := json.MarshalIndent(entries, "", "  ")
			fmt.Println(string(data))
			return nil
		}

		if len(entries) == 0 {
			fmt.Println("No audit entries found")
			return nil
		}

		fmt.Printf("Found %d audit entries:\n\n", len(entries))
		for _, e := range entries {
			status := "✓"
			if !e.Success {
				status = "✗"
			}
			timestamp := time.Now().Format(time.RFC3339)
			if e.Timestamp > 0 {
				timestamp = time.Unix(e.Timestamp, 0).Format(time.RFC3339)
			}
			fmt.Printf("[%s] %s %s %s %s\n", timestamp, status, e.Action, e.Target, e.RemoteAddr)
			if e.Details != "" {
				fmt.Printf("  Details: %s\n", e.Details)
			}
		}

		return nil
	},
}

var auditExportCmd = &cobra.Command{
	Use:   "export [output file]",
	Short: "Export audit log to a file",
	Long:  `Exports the audit log to a file for compliance or archival purposes.`,
	Args:  cobra.ExactArgs(1),
	RunE: func(cmd *cobra.Command, args []string) error {
		outputPath := args[0]

		entries, err := audit.List(audit.Filter{Limit: 100000})
		if err != nil {
			return fmt.Errorf("failed to get audit entries: %w", err)
		}

		data, err := json.MarshalIndent(entries, "", "  ")
		if err != nil {
			return fmt.Errorf("failed to marshal audit entries: %w", err)
		}

		if err := os.WriteFile(outputPath, data, 0600); err != nil {
			return fmt.Errorf("failed to write audit file: %w", err)
		}

		fmt.Printf("✓ Exported %d audit entries to %s\n", len(entries), outputPath)
		return nil
	},
}

var auditClearCmd = &cobra.Command{
	Use:   "clear",
	Short: "Clear audit log entries",
	Long:  `Clears audit log entries. Requires confirmation in non-enterprise mode.`,
	RunE: func(cmd *cobra.Command, args []string) error {
		if !cmd.Flag("force").Changed {
			fmt.Print("Are you sure you want to clear the audit log? (y/N): ")
			var response string
			fmt.Scanln(&response)
			if response != "y" && response != "Y" {
				fmt.Println("Aborted")
				return nil
			}
		}

		if err := audit.Clear(); err != nil {
			return fmt.Errorf("failed to clear audit log: %w", err)
		}

		fmt.Println("✓ Audit log cleared")
		return nil
	},
}

func init() {
	auditCmd.AddCommand(auditListCmd, auditExportCmd, auditClearCmd)

	auditListCmd.Flags().Bool("json", false, "Output as JSON")
	auditListCmd.Flags().String("since", "", "Filter entries since timestamp")
	auditListCmd.Flags().String("action", "", "Filter by action type")
	auditListCmd.Flags().String("target", "", "Filter by target")
	auditListCmd.Flags().String("success", "", "Filter by success status")

	auditClearCmd.Flags().BoolP("force", "f", false, "Skip confirmation")
}
