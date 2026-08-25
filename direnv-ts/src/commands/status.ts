/**
 * Status command - show current environment state
 */

import type { EnvManager } from '../core/env-manager.js';
import type { SecurityManager } from '../core/security-manager.js';
import type { DirectoryMonitor } from '../core/directory-monitor.js';
import type { Logger } from '../utils/logger.js';
import { ENVRC_FILENAME, ENV_FILENAME } from '../types.js';

export async function statusCommand(
  envManager: EnvManager,
  securityManager: SecurityManager,
  monitor: DirectoryMonitor,
  logger: Logger,
  _args: string[]
): Promise<number> {
  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║                    direnv-ts Status                         ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  // Current directory
  const currentDir = monitor.getCurrentDirectory();
  console.log(`\x1b[36mCurrent Directory:\x1b[0m ${currentDir}`);

  // Loaded environments
  const states = envManager.getDirectoryStates();
  console.log(`\n\x1b[36mLoaded Environments:\x1b[0m ${states.size}`);

  if (states.size > 0) {
    console.log('\n┌─────────────────────────────────────────────────────────────────┐');
    console.log('│ Directory                     │ Status │ Env File              │');
    console.log('├────────────────────────────────┼────────┼───────────────────────┤');

    for (const [path, state] of states) {
      const shortPath = path.length > 29 ? '...' + path.slice(-26) : path;
      const hasEnvrc = state.envFile?.type === 'envrc';
      const fileType = hasEnvrc ? ENVRC_FILENAME : ENV_FILENAME;
      const status = state.envFile ? '\x1b[32m✓ Loaded\x1b[0m' : '\x1b[90m○ None\x1b[0m';

      console.log(`│ ${shortPath.padEnd(29)} │ ${status} │ ${fileType.padEnd(21)} │`);
    }
    console.log('└─────────────────────────────────────────────────────────────────┘');
  }

  // Environment variables
  const variables = envManager.getLoadedVariables();
  console.log(`\n\x1b[36mLoaded Variables:\x1b[0m ${variables.size}`);

  if (variables.size > 0) {
    console.log('\n┌─────────────────────────────────────────────────────────────────┐');
    console.log('│ Key                           │ Value                          │');
    console.log('├───────────────────────────────┼────────────────────────────────┤');

    for (const [key, variable] of variables) {
      const shortKey = key.length > 29 ? key.slice(0, 26) + '...' : key;
      const shortValue = variable.value.length > 30
        ? variable.value.slice(0, 27) + '...'
        : variable.value;

      console.log(`│ ${shortKey.padEnd(29)} │ ${shortValue.padEnd(30)} │`);
    }
    console.log('└───────────────────────────────┴────────────────────────────────┘');
  }

  // Approvals
  const approvals = securityManager.getAllApprovals();
  const approved = approvals.filter(a => a.status === 'approved').length;
  const pending = approvals.filter(a => a.status === 'pending').length;
  const blocked = approvals.filter(a => a.status === 'blocked').length;

  console.log(`\n\x1b[36mApprovals:\x1b[0m`);
  console.log('┌─────────────────────────────────────────────────────────────────┐');
  console.log(`│ \x1b[32m✓ Approved:\x1b[0m ${String(approved).padStart(4)} │ \x1b[33m△ Pending:\x1b[0m ${String(pending).padStart(4)} │ \x1b[31m✗ Blocked:\x1b[0m ${String(blocked).padStart(4)} │`);
  console.log('└─────────────────────────────────────────────────────────────────┘');

  // Monitor status
  console.log(`\n\x1b[36mMonitor:\x1b[0m ${monitor.isRunning() ? '\x1b[32mRunning\x1b[0m' : '\x1b[90mStopped\x1b[0m'}`);

  console.log('');
  return 0;
}
