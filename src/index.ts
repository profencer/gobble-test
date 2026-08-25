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
export * from './cli';
export * from './core/envrc-parser';
export * from './core/directory-watcher';
export * from './core/environment-manager';
export * from './core/allow-deny-registry';
export * from './core/shell-hook-generator';
export * from './config/config-manager';
export * from './types';
export * from './utils';
