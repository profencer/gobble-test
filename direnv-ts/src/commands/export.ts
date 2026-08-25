/**
 * Export command - output environment variables in various formats
 */

import type { EnvManager } from '../core/env-manager.js';
import type { Logger } from '../utils/logger.js';
import type { ExportFormat } from '../types.js';

export async function exportCommand(
  envManager: EnvManager,
  logger: Logger,
  args: string[]
): Promise<number> {
  // Parse format from args
  let format: ExportFormat = 'shell';

  for (const arg of args) {
    if (['shell', 'json', 'export', 'json-full'].includes(arg)) {
      format = arg as ExportFormat;
    }
  }

  const variables = envManager.getVariablesAsObject();

  switch (format) {
    case 'shell':
      outputShell(variables);
      break;
    case 'json':
      outputJson(variables);
      break;
    case 'json-full':
      outputJsonFull(envManager);
      break;
    case 'export':
      outputExport(variables);
      break;
  }

  return 0;
}

function outputShell(vars: Record<string, string>): void {
  for (const [key, value] of Object.entries(vars)) {
    const escaped = value.replace(/'/g, "'\\''");
    console.log(`export ${key}='${escaped}'`);
  }
}

function outputJson(vars: Record<string, string>): void {
  console.log(JSON.stringify(vars, null, 0));
}

function outputJsonFull(envManager: EnvManager): void {
  const variables = envManager.getLoadedVariables();
  const output: Record<string, unknown> = {};

  for (const [key, variable] of variables) {
    output[key] = {
      value: variable.value,
      source: variable.source,
      line: variable.line ?? null,
    };
  }

  console.log(JSON.stringify(output, null, 2));
}

function outputExport(vars: Record<string, string>): void {
  for (const [key, value] of Object.entries(vars)) {
    const escaped = value.replace(/"/g, '\\"');
    console.log(`declare -x ${key}="${escaped}"`);
  }
}
