/**
 * Environment variable diff utilities
 */

import type { EnvVariable, DiffResult, MapLike } from '../types.js';

/**
 * Compare two sets of environment variables and produce a diff
 */
export function computeDiff(
  oldVars: MapLike<string, EnvVariable>,
  newVars: MapLike<string, EnvVariable>
): DiffResult {
  const result: DiffResult = {
    added: [],
    removed: [],
    changed: [],
    unchanged: [],
  };

  const oldKeys = new Set(Object.keys(oldVars));
  const newKeys = new Set(Object.keys(newVars));

  // Find added and changed
  for (const key of newKeys) {
    const newVar = newVars[key];
    if (!newVar) continue;

    if (!oldKeys.has(key)) {
      result.added.push(newVar);
    } else {
      const oldVar = oldVars[key];
      if (oldVar && oldVar.value !== newVar.value) {
        result.changed.push({
          key,
          oldValue: oldVar.value,
          newValue: newVar.value,
        });
      } else if (oldVar && oldVar.value === newVar.value) {
        result.unchanged.push(newVar);
      }
    }
  }

  // Find removed
  for (const key of oldKeys) {
    if (!newKeys.has(key)) {
      const oldVar = oldVars[key];
      if (oldVar) {
        result.removed.push(oldVar);
      }
    }
  }

  return result;
}

/**
 * Format diff as shell export statements
 */
export function formatDiffAsShell(diff: DiffResult): string {
  const lines: string[] = [];

  for (const var_ of diff.removed) {
    lines.push(`unset ${var_.key}`);
  }

  for (const var_ of diff.added) {
    lines.push(`export ${var_.key}="${escapeShellValue(var_.value)}"`);
  }

  for (const change of diff.changed) {
    lines.push(`export ${change.key}="${escapeShellValue(change.newValue)}"`);
  }

  return lines.join('\n');
}

/**
 * Format diff as JSON
 */
export function formatDiffAsJson(diff: DiffResult): string {
  const obj: Record<string, { value: string; status: 'added' | 'removed' | 'changed' | 'unchanged' }> = {};

  for (const var_ of diff.added) {
    obj[var_.key] = { value: var_.value, status: 'added' };
  }

  for (const var_ of diff.removed) {
    obj[var_.key] = { value: var_.value, status: 'removed' };
  }

  for (const change of diff.changed) {
    obj[change.key] = { value: change.newValue, status: 'changed' };
  }

  for (const var_ of diff.unchanged) {
    obj[var_.key] = { value: var_.value, status: 'unchanged' };
  }

  return JSON.stringify(obj, null, 2);
}

/**
 * Format diff as human-readable text
 */
export function formatDiffAsText(diff: DiffResult): string {
  const lines: string[] = [];

  if (diff.added.length > 0) {
    lines.push('\x1b[32m+ Added:\x1b[0m');
    for (const var_ of diff.added) {
      lines.push(`  ${var_.key}=${var_.value} (from ${var_.source})`);
    }
  }

  if (diff.removed.length > 0) {
    lines.push('\x1b[31m- Removed:\x1b[0m');
    for (const var_ of diff.removed) {
      lines.push(`  ${var_.key}=${var_.value}`);
    }
  }

  if (diff.changed.length > 0) {
    lines.push('\x1b[33m~ Changed:\x1b[0m');
    for (const change of diff.changed) {
      lines.push(`  ${change.key}: ${change.oldValue} → ${change.newValue}`);
    }
  }

  if (diff.unchanged.length > 0) {
    lines.push('\x1b[90m= Unchanged:\x1b[0m');
    for (const var_ of diff.unchanged) {
      lines.push(`  ${var_.key}=${var_.value}`);
    }
  }

  if (lines.length === 0) {
    return 'No changes';
  }

  return lines.join('\n');
}

/**
 * Escape a value for shell output
 */
function escapeShellValue(value: string): string {
  return value.replace(/'/g, "'\\''");
}

/**
 * Check if there are any actual changes in the diff
 */
export function hasChanges(diff: DiffResult): boolean {
  return (
    diff.added.length > 0 ||
    diff.removed.length > 0 ||
    diff.changed.length > 0
  );
}
