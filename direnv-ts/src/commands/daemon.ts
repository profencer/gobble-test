/**
 * Daemon command - run direnv-ts as a background daemon
 */

import type { EnvManager } from '../core/env-manager.js';
import type { SecurityManager } from '../core/security-manager.js';
import type { DirectoryMonitor, DirectoryChange } from '../core/directory-monitor.js';
import type { Logger } from '../utils/logger.js';
import type { DiffResult } from '../types.js';
import { formatDiffAsShell, hasChanges } from '../utils/diff.js';

export interface DaemonOptions {
  stdout: boolean;
  stderr: boolean;
  quiet: boolean;
}

export async function daemonCommand(
  envManager: EnvManager,
  securityManager: SecurityManager,
  monitor: DirectoryMonitor,
  logger: Logger,
  _args: string[],
  options: DaemonOptions = { stdout: true, stderr: true, quiet: false }
): Promise<number> {
  console.log('\x1b[36m╔══════════════════════════════════════════════════════════════╗\x1b[0m');
  console.log('\x1b[36m║               direnv-ts Daemon Starting...                   ║\x1b[0m');
  console.log('\x1b[36m╚══════════════════════════════════════════════════════════════╝\x1b[0m\n');

  // Initialize security manager
  await securityManager.initialize();

  // Set up directory change handler
  const handleChange = async (change: DirectoryChange): Promise<void> => {
    if (change.type === 'exit') {
      // Unload environment when leaving directory
      const result = await envManager.unloadFromDirectory(change.path);
      if (result.diff && hasChanges(result.diff)) {
        outputDiff(result.diff, options);
      }
    } else if (change.type === 'enter' || change.type === 'modify') {
      // Load environment when entering or when files are modified
      const dir = change.type === 'modify'
        ? change.path.substring(0, change.path.lastIndexOf('/'))
        : change.path;

      const result = await envManager.loadFromDirectory(dir, false);
      if (result.success && result.diff) {
        outputDiff(result.diff, options);
      }
    }
  };

  // Register change handler
  monitor.onChange(handleChange);

  // Load initial environment
  const currentDir = monitor.getCurrentDirectory();
  console.log(`\x1b[36mCurrent directory:\x1b[0m ${currentDir}`);

  const initialResult = await envManager.loadFromDirectory(currentDir, false);

  if (initialResult.success && initialResult.diff) {
    if (!options.quiet) {
      console.log('\n\x1b[32m✓ Initial environment loaded\x1b[0m');
    }
    outputDiff(initialResult.diff, options);
  } else if (!initialResult.success && initialResult.error) {
    if (!options.quiet) {
      console.log(`\x1b[33m△ ${initialResult.error}\x1b[0m`);
    }
  }

  // Start monitoring
  monitor.start();

  // Print status
  console.log('\x1b[32m✓ Daemon is running\x1b[0m');
  console.log('\x1b[90m  Press Ctrl+C to stop\x1b[0m\n');

  // Handle signals
  const cleanup = async (): Promise<void> => {
    if (!options.quiet) {
      console.log('\n\n\x1b[33m△ Shutting down daemon...\x1b[0m');
    }

    monitor.stop();

    // Unload all environments
    const states = envManager.getDirectoryStates();
    for (const [path] of states) {
      await envManager.unloadFromDirectory(path);
    }

    if (!options.quiet) {
      console.log('\x1b[32m✓ Daemon stopped\x1b[0m');
    }
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  // Keep process running
  await new Promise<void>((resolve) => {
    process.on('beforeExit', () => {
      cleanup().then(() => resolve());
    });
  });

  return 0;
}

function outputDiff(diff: DiffResult, options: DaemonOptions): void {
  if (options.stdout) {
    const shellOutput = formatDiffAsShell(diff);
    if (shellOutput) {
      console.log(shellOutput);
    }
  }
}
