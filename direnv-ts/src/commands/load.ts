/**
 * Load command - load environment from a directory (one-shot mode)
 */

import { resolve, isAbsolute } from 'path';
import type { EnvManager } from '../core/env-manager.js';
import type { SecurityManager } from '../core/security-manager.js';
import type { Logger } from '../utils/logger.js';

export async function loadCommand(
  envManager: EnvManager,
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

  console.log(`\x1b[36mLoading environment from:\x1b[0m ${targetPath}`);

  try {
    // Load environment from directory
    const result = await envManager.loadFromDirectory(targetPath, false);

    if (!result.success) {
      console.error(`\x1b[31m✗ Failed to load:\x1b[0m ${result.error}`);
      return 1;
    }

    if (result.diff) {
      const { added, removed, changed } = result.diff;

      if (added.length === 0 && removed.length === 0 && changed.length === 0) {
        console.log('\x1b[90mNo changes in environment\x1b[0m');
      } else {
        console.log('\n\x1b[32m✓ Environment loaded successfully\x1b[0m\n');

        if (added.length > 0) {
          console.log('\x1b[32m+ Added variables:\x1b[0m');
          for (const v of added) {
            console.log(`  ${v.key}=${v.value}`);
          }
        }

        if (removed.length > 0) {
          console.log('\x1b[31m- Removed variables:\x1b[0m');
          for (const v of removed) {
            console.log(`  ${v.key}`);
          }
        }

        if (changed.length > 0) {
          console.log('\x1b[33m~ Changed variables:\x1b[0m');
          for (const c of changed) {
            console.log(`  ${c.key}: ${c.oldValue} → ${c.newValue}`);
          }
        }
      }
    }

    return 0;
  } catch (error) {
    console.error(`\x1b[31m✗ Error:\x1b[0m Failed to load environment`);
    console.error(`  ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}
