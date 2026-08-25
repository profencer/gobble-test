/**
 * Envdir - Environment variable manager for directories
 * 
 * Enterprise-grade TypeScript implementation of direnv functionality.
 * This is the main entry point for the application.
 */

import { buildProgram } from './cli';

/**
 * Main entry point for the envdir CLI
 */
async function main(): Promise<void> {
  try {
    const program = buildProgram();
    await program.parseAsync(process.argv);
  } catch (error) {
    console.error('Fatal error:', error);
    process.exit(1);
  }
}

// Run the application
main().catch((error) => {
  console.error('Unhandled error:', error);
  process.exit(1);
});

// Export modules for programmatic use
export { buildProgram } from './cli';
export { createAllowCommand, createDenyCommand, createStatusCommand, createClearCommand, createExportCommand, createHookCommand, createCheckCommand, createReloadCommand, createWatchCommand, createVersionCommand, createHelpCommand } from './cli';
export { EnvrcParser, EnvrcParseResult, EnvrcDirective } from './core/envrc-parser';
export { DirectoryWatcher, DirectoryWatcherEvents } from './core/directory-watcher';
export { EnvironmentManager, LoadResult, LoadOptions, LoadedVariable } from './core/environment-manager';
export { AllowDenyRegistry, RegistryEntry, RegistryStatus, RegistryStatistics } from './core/allow-deny-registry';
export { ShellHookGenerator, ShellHookOptions } from './core/shell-hook-generator';
export { ConfigManager, Config, ConfigOptions } from './config/config-manager';
export * from './types';
export * from './utils';
