// Package cmd contains the CLI command implementations for envmaster.
package cmd

import (
	"fmt"
	"os"

	"github.com/arseiny/envmaster/internal/audit"
	"github.com/arseiny/envmaster/internal/config"
	"github.com/arseiny/envmaster/internal/encryption"
	"github.com/arseiny/envmaster/internal/loader"
	"github.com/arseiny/envmaster/internal/multienv"
	"github.com/arseiny/envmaster/internal/watcher"
	"github.com/spf13/cobra"
)

// rootCmd represents the base command when no subcommand is run
var rootCmd = &cobra.Command{
	Use:   "envmaster",
	Short: "Enterprise-ready environment variable management",
	Long: `Envmaster is a direnv-inspired CLI tool for managing environment 
variables per directory with enterprise features like encryption, 
audit logging, multi-environment support, and secret integration.`,
	PersistentPreRun: func(cmd *cobra.Command, args []string) {
		// Initialize audit logger
		audit.Init(config.GetAuditLogPath())
	},
	PersistentPostRun: func(cmd *cobra.Command, args []string) {
		audit.Close()
	},
}

// Execute adds all child commands to the root command and sets flags appropriately
func Execute() {
	if err := rootCmd.Execute(); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
}

func init() {
	rootCmd.PersistentFlags().BoolP("verbose", "v", false, "Enable verbose output")
	rootCmd.PersistentFlags().StringVar(&config.ConfigFile, "config", "", "Config file path")
	rootCmd.PersistentFlags().StringVar(&config.Env, "env", "development", "Environment (development/staging/production)")
	
	// Register all commands
	rootCmd.AddCommand(
		allowCmd,
		denyCmd,
		blockCmd,
		catCmd,
		disabledCmd,
		editCmd,
		envCmd,
		exportCmd,
		helpCmd,
		hookCmd,
		lsCmd,
		statusCmd,
		trustCmd,
		unloadCmd,
		versionCmd,
		auditCmd,
		encryptCmd,
		decryptCmd,
		scanCmd,
		syncCmd,
	)
}

// Global variables for commands
var verbose bool

func init() {
	rootCmd.PersistentFlags().BoolVarP(&verbose, "verbose", "V", false, "Enable verbose output")
}

// Config management
var cfg *config.Config

func loadConfig() (*config.Config, error) {
	if cfg != nil {
		return cfg, nil
	}
	var err error
	cfg, err = config.Load()
	if err != nil {
		return nil, fmt.Errorf("failed to load config: %w", err)
	}
	return cfg, nil
}

// Environment loader instance
func getLoader() (*loader.Loader, error) {
	cfg, err := loadConfig()
	if err != nil {
		return nil, err
	}
	
	l := loader.New(
		loader.WithConfig(cfg),
		loader.WithEncryption(encryption.NewAESEncryptor(cfg.MasterKey)),
		loader.WithMultiEnv(multienv.NewMultiEnv()),
	)
	
	return l, nil
}

// File watcher instance  
func getWatcher() (*watcher.Watcher, error) {
	cfg, err := loadConfig()
	if err != nil {
		return nil, err
	}
	return watcher.New(watcher.WithConfig(cfg)), nil
}
