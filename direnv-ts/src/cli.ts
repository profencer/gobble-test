#!/usr/bin/env node

/**
 * direnv-ts CLI
 *
 * Enterprise-ready directory-based environment management tool
 */

import { resolve, isAbsolute } from 'path';
import type { Config, CliCommand, LogLevel } from './types.js';
import { DEFAULT_CONFIG } from './types.js';
import { createLogger, Logger } from './utils/logger.js';
import { createEnvManager } from './core/env-manager.js';
import { createSecurityManager } from './core/security-manager.js';
import { createDirectoryMonitor } from './core/directory-monitor.js';
import { statusCommand } from './commands/status.js';
import { allowCommand } from './commands/allow.js';
import { blockCommand } from './commands/block.js';
import { exportCommand } from './commands/export.js';
import { loadCommand } from './commands/load.js';
import { daemonCommand, DaemonOptions } from './commands/daemon.js';

const VERSION = '1.0.0';

interface ParsedArgs {
  command: CliCommand;
  args: string[];
  options: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const args = [...argv];
  const options: Record<string, string | boolean> = {};
  let command: CliCommand = 'help';

  while (args.length > 0) {
    const arg = args[0] ?? '';

    if (arg.startsWith('-')) {
      // Handle options
      if (arg === '-v' || arg === '--verbose') {
        options.verbose = true;
        args.shift();
      } else if (arg === '-q' || arg === '--quiet') {
        options.quiet = true;
        args.shift();
      } else if (arg === '-c' || arg === '--config') {
        args.shift();
        options.config = args.shift() ?? '';
      } else if (arg === '--log-level') {
        args.shift();
        options.logLevel = args.shift() ?? 'info';
      } else if (arg === '--version') {
        command = 'version';
        args.shift();
        break;
      } else if (arg === '--help' || arg === '-h') {
        command = 'help';
        args.shift();
        break;
      } else {
        args.shift();
      }
    } else {
      // Handle commands
      const potentialCommand = arg as CliCommand;
      if (['status', 'allow', 'block', 'export', 'load', 'unload', 'diff', 'edit', 'revoke', 'daemon', 'help', 'version'].includes(potentialCommand)) {
        command = potentialCommand;
        args.shift();
        break;
      } else {
        args.shift();
      }
    }
  }

  return {
    command,
    args,
    options,
  };
}

async function runCommand(parsed: ParsedArgs): Promise<number> {
  // Build config
  const config: Config = {
    ...DEFAULT_CONFIG,
    logLevel: (parsed.options.logLevel as LogLevel) ?? DEFAULT_CONFIG.logLevel,
  };

  // Create logger
  const logger = createLogger(config);

  // Create core components
  const securityManager = createSecurityManager(config, logger);
  await securityManager.initialize();

  const envManager = createEnvManager(config, logger, securityManager);
  const monitor = createDirectoryMonitor(config, logger);

  // Set current directory
  const cwd = process.cwd();
  envManager.setCurrentDirectory(cwd);
  monitor.setCurrentDirectory(cwd);

  // Run command
  switch (parsed.command) {
    case 'status':
      return statusCommand(envManager, securityManager, monitor, logger, parsed.args);

    case 'allow':
      return allowCommand(securityManager, logger, parsed.args);

    case 'block':
      return blockCommand(securityManager, logger, parsed.args);

    case 'export':
      return exportCommand(envManager, logger, parsed.args);

    case 'load':
      return loadCommand(envManager, securityManager, logger, parsed.args);

    case 'daemon': {
      const daemonOptions: DaemonOptions = {
        stdout: !parsed.options.quiet,
        stderr: !parsed.options.quiet,
        quiet: parsed.options.quiet === true,
      };
      return daemonCommand(
        envManager,
        securityManager,
        monitor,
        logger,
        parsed.args,
        daemonOptions
      );
    }

    case 'revoke':
      await securityManager.revokeAll();
      console.log('\x1b[32m✓\x1b[0m All approvals have been revoked');
      return 0;

    case 'diff': {
      const variables = envManager.getLoadedVariables();
      console.log('\x1b[36mCurrent environment variables:\x1b[0m');
      for (const [key, variable] of variables) {
        console.log(`  ${key}=${variable.value}`);
      }
      return 0;
    }

    case 'edit': {
      let targetPath = parsed.args[0] ?? process.cwd();
      if (!isAbsolute(targetPath)) {
        targetPath = resolve(process.cwd(), targetPath);
      }

      const envrcPath = `${targetPath}/.envrc`;
      const envPath = `${targetPath}/.env`;

      // Check which file exists or neither
      const fs = await import('fs/promises');
      try {
        await fs.access(envrcPath);
        console.log(`Opening ${envrcPath} in editor...`);
        const { exec } = await import('child_process');
        const editor = process.env.EDITOR ?? 'vi';
        exec(`${editor} "${envrcPath}"`);
      } catch {
        try {
          await fs.access(envPath);
          console.log(`Opening ${envPath} in editor...`);
          const { exec } = await import('child_process');
          const editor = process.env.EDITOR ?? 'vi';
          exec(`${editor} "${envPath}"`);
        } catch {
          console.error(`\x1b[31m✗ Error:\x1b[0m No .envrc or .env file found in ${targetPath}`);
          return 1;
        }
      }
      return 0;
    }

    case 'version':
      console.log(`direnv-ts v${VERSION}`);
      return 0;

    case 'help':
    default:
      printHelp();
      return parsed.command === 'help' ? 0 : 1;
  }
}

function printHelp(): void {
  console.log(`
\x1b[36mdirenv-ts\x1b[0m v${VERSION} - Enterprise-ready directory-based environment management

\x1b[1mUSAGE\x1b[0m
  direnv <command> [options]

\x1b[1mCOMMANDS\x1b[0m
  \x1b[32mstatus\x1b[0m          Show current environment status
  \x1b[32mallow\x1b[0m [path]     Approve a .envrc file
  \x1b[32mblock\x1b[0m [path]     Block a .envrc file
  \x1b[32mexport\x1b[0m [format]  Export environment variables
  \x1b[32mload\x1b[0m [path]      Load environment from directory (one-shot)
  \x1b[32munload\x1b[0m [path]    Unload environment from directory
  \x1b[32mdiff\x1b[0m             Show environment variable changes
  \x1b[32medit\x1b[0m [path]      Edit .envrc file in editor
  \x1b[32mrevoke\x1b[0m           Revoke all file approvals
  \x1b[32mdaemon\x1b[0m           Start daemon mode (monitors directory changes)
  \x1b[32mhelp\x1b[0m             Show this help message
  \x1b[32mversion\x1b[0m          Show version information

\x1b[1mOPTIONS\x1b[0m
  -v, --verbose       Enable verbose output
  -q, --quiet         Suppress output
  --log-level <level> Set log level (debug, info, warn, error)
  -h, --help          Show help

\x1b[1mEXPORT FORMATS\x1b[0m
  shell        Shell export statements (default)
  json         JSON object format
  json-full    JSON with source information
  export       Bash declare statements

\x1b[1mEXAMPLES\x1b[0m
  direnv status
  direnv allow
  direnv export json
  direnv daemon

\x1b[1mFILES\x1b[0m
  .envrc   Directory-specific environment (bash syntax)
  .env     Directory-specific environment (KEY=VALUE)
  ~/.config/direnv-ts/  Configuration directory

\x1b[1mDESCRIPTION\x1b[0m
  direnv-ts automatically loads and unloads environment variables
  based on your current directory. Simply place a .envrc or .env
  file in a directory, approve it, and the variables will be
  automatically loaded when you enter that directory.
`);
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);

  if (argv.length === 0) {
    printHelp();
    process.exit(1);
  }

  const parsed = parseArgs(argv);

  try {
    const exitCode = await runCommand(parsed);
    process.exit(exitCode);
  } catch (error) {
    console.error('\x1b[31mFatal error:\x1b[0m', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

main();
