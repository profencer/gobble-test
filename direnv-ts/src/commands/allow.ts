/**
 * Allow command - approve a .envrc file
 */

import { readFile } from 'fs/promises';
import { access } from 'fs/promises';
import { resolve, join, isAbsolute } from 'path';
import type { SecurityManager } from '../core/security-manager.js';
import type { Logger } from '../utils/logger.js';
import { ENVRC_FILENAME, ENV_FILENAME } from '../types.js';

export async function allowCommand(
  securityManager: SecurityManager,
  logger: Logger,
  args: string[]
): Promise<number> {
  // Get target path
  let targetPath = args[0] ?? process.cwd();

  // Make path absolute if relative
  if (!isAbsolute(targetPath)) {
    targetPath = resolve(process.cwd(), targetPath);
  }

  // Try to find .envrc or .env file
  let filePath: string | null = null;
  const envrcPath = join(targetPath, ENVRC_FILENAME);
  const envPath = join(targetPath, ENV_FILENAME);

  try {
    await access(envrcPath);
    filePath = envrcPath;
  } catch {
    try {
      await access(envPath);
      filePath = envPath;
    } catch {
      console.error(`\x1b[31m✗ Error:\x1b[0m No .envrc or .env file found in ${targetPath}`);
      return 1;
    }
  }

  if (!filePath) {
    console.error(`\x1b[31m✗ Error:\x1b[0m Could not determine env file path`);
    return 1;
  }

  try {
    // Read file content
    const content = await readFile(filePath, 'utf-8');

    // Get current approval status
    const previousStatus = securityManager.getApprovalState(filePath);

    // Approve the file
    await securityManager.approve(filePath, content);

    const statusIcon = previousStatus === 'approved' ? '\x1b[32m✓\x1b[0m' : '\x1b[32m✓\x1b[0m';
    const statusText = previousStatus === 'approved' ? 're-approved' : 'approved';

    console.log(`\n${statusIcon} Successfully ${statusText}: ${filePath}`);
    console.log(`  Previous status: ${previousStatus}`);

    return 0;
  } catch (error) {
    console.error(`\x1b[31m✗ Error:\x1b[0m Failed to approve file`);
    console.error(`  ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}
