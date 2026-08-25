/**
 * CLI Commands for Envdir
 */

import { Command } from 'commander';
import * as path from 'path';
import { logger } from '../utils';
import { FileUtils } from '../utils';
import { AllowDenyRegistry } from '../core/allow-deny-registry';
import { EnvironmentManager } from '../core/environment-manager';
import { ShellHookGenerator } from '../core/shell-hook-generator';
import { getConfigManager } from '../config/config-manager';
import { ShellType } from '../types';

/**
 * Get the registry instance
 */
function getRegistry(): AllowDenyRegistry {
  const config = getConfigManager();
  return new AllowDenyRegistry(config.getConfigDir());
}

/**
 * Get the environment manager instance
 */
function getEnvManager(): EnvironmentManager {
  const config = getConfigManager();
  const registry = getRegistry();
  return new EnvironmentManager(registry, {
    rcFileName: config.get('rcFileName'),
  });
}

/**
 * Print ASCII banner
 */
function printBanner(): void {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   ██████╗ ██████╗ ██╗███████╗███╗   ███╗                  ║
║   ██╔══██╗██╔══██╗██║██╔════╝████╗ ████║                  ║
║   ██████╔╝██████╔╝██║███████╗██╔████╔██║                  ║
║   ██╔═══╝ ██╔══██╗██║╚════██║██║╚██╔╝██║                  ║
║   ██║     ██║  ██║██║███████║██║ ╚═╝ ██║                  ║
║   ╚═╝     ╚═╝  ╚═╝╚═╝╚══════╝╚═╝     ╚═╝                  ║
║                                                           ║
║   Environment variable manager for directories           ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
  `);
}

/**
 * Create the allow command
 */
export function createAllowCommand(): Command {
  return new Command('allow')
    .description('Allow the .envrc in the current or specified directory')
    .argument('[directory]', 'Directory to allow (default: current directory)')
    .option('-f, --force', 'Force allow without confirmation')
    .option('-v, --verbose', 'Show verbose output')
    .action(async (directory: string | undefined, options: { force?: boolean; verbose?: boolean }) => {
      const dirPath = directory || process.cwd();
      const normalizedPath = FileUtils.normalizePath(dirPath);
      const rcFilePath = path.join(normalizedPath, '.envrc');

      if (!FileUtils.exists(rcFilePath)) {
        logger.error(`No .envrc found in: ${normalizedPath}`);
        process.exit(1);
      }

      // Calculate content hash
      const contentHash = FileUtils.calculateHash(rcFilePath);
      
      if (!options.force) {
        console.log(`Allowing .envrc in: ${normalizedPath}`);
        console.log(`Hash: ${contentHash}`);
        console.log('\nThis will allow the .envrc file to load environment variables.');
        
        const readline = await import('readline');
        const rl = readline.createInterface({
          input: process.stdin,
          output: process.stdout,
        });

        const answer = await new Promise<string>((resolve) => {
          rl.question('Proceed? [y/N] ', resolve);
        });
        rl.close();

        if (answer.toLowerCase() !== 'y') {
          console.log('Cancelled.');
          process.exit(0);
        }
      }

      const registry = getRegistry();
      await registry.allow(normalizedPath, contentHash || undefined);
      
      logger.success(`Allowed: ${normalizedPath}`);

      // Try to load the environment
      if (options.verbose) {
        const envManager = getEnvManager();
        const result = await envManager.loadForDirectory(normalizedPath);
        
        if (result.success) {
          console.log(`\nLoaded ${result.loaded.length} environment variables`);
        } else if (result.errors.length > 0) {
          console.log(`\nErrors: ${result.errors.join(', ')}`);
        }
      }
    });
}

/**
 * Create the deny command
 */
export function createDenyCommand(): Command {
  return new Command('deny')
    .description('Deny the .envrc in the current or specified directory')
    .argument('[directory]', 'Directory to deny (default: current directory)')
    .option('-f, --force', 'Force deny without confirmation')
    .option('-v, --verbose', 'Show verbose output')
    .action(async (directory: string | undefined, options: { force?: boolean; verbose?: boolean }) => {
      const dirPath = directory || process.cwd();
      const normalizedPath = FileUtils.normalizePath(dirPath);

      const registry = getRegistry();
      const status = await registry.getStatus(normalizedPath);

      if (status === 'not_found') {
        logger.warn(`No entry found in registry for: ${normalizedPath}`);
        console.log('Use "envdir allow" first to add this directory to the registry.');
        process.exit(1);
      }

      if (!options.force) {
        console.log(`Denying .envrc in: ${normalizedPath}`);
        
        const readline = await import('readline');
        const rl = readline.createInterface({
          input: process.stdin,
          output: process.stdout,
        });

        const answer = await new Promise<string>((resolve) => {
          rl.question('This will unload environment variables from this directory. Proceed? [y/N] ', resolve);
        });
        rl.close();

        if (answer.toLowerCase() !== 'y') {
          console.log('Cancelled.');
          process.exit(0);
        }
      }

      await registry.deny(normalizedPath);
      logger.success(`Denied: ${normalizedPath}`);

      // Unload the environment
      const envManager = getEnvManager();
      const result = envManager.unloadForDirectory(normalizedPath);
      
      if (options.verbose && result.unloaded.length > 0) {
        console.log(`\nUnloaded ${result.unloaded.length} environment variables`);
      }
    });
}

/**
 * Create the status command
 */
export function createStatusCommand(): Command {
  return new Command('status')
    .description('Show the status of .envrc files')
    .option('-d, --detailed', 'Show detailed information')
    .option('-j, --json', 'Output as JSON')
    .action(async (options: { detailed?: boolean; json?: boolean }) => {
      const registry = getRegistry();
      const cwd = process.cwd();
      const entries = await registry.getAllEntries();

      if (options.json) {
        const output = {
          currentDirectory: cwd,
          currentStatus: await registry.getStatus(cwd),
          entries: entries.map(e => ({
            path: e.path,
            status: e.status,
            contentHash: e.contentHash,
            createdAt: e.createdAt,
            updatedAt: e.updatedAt,
          })),
          statistics: await registry.getStatistics(),
        };
        console.log(JSON.stringify(output, null, 2));
        return;
      }

      // Show current directory status
      const currentStatus = await registry.getStatus(cwd);
      const rcFilePath = path.join(cwd, '.envrc');
      const hasEnvrc = FileUtils.exists(rcFilePath);

      console.log('\n=== Current Directory ===');
      console.log(`Directory: ${cwd}`);
      console.log(`.envrc present: ${hasEnvrc ? 'Yes' : 'No'}`);
      console.log(`Status: ${currentStatus}`);

      if (currentStatus === 'pending') {
        console.log('\n⚠️  This directory needs to be allowed. Run "envdir allow" to allow it.');
      } else if (currentStatus === 'allowed') {
        console.log('\n✅ This directory is allowed and active.');
      } else if (currentStatus === 'denied') {
        console.log('\n❌ This directory is denied.');
      }

      if (entries.length > 0) {
        console.log('\n=== All Entries ===');
        
        const stats = await registry.getStatistics();
        console.log(`Total: ${stats.total} | Allowed: ${stats.allowed} | Denied: ${stats.denied} | Pending: ${stats.pending}`);

        if (options.detailed) {
          console.log('\n');
          for (const entry of entries) {
            console.log(`${entry.path}`);
            console.log(`  Status: ${entry.status}`);
            console.log(`  Hash: ${entry.contentHash.substring(0, 16)}...`);
            console.log(`  Updated: ${entry.updatedAt}`);
            console.log('');
          }
        }
      } else {
        console.log('\nNo directories in registry.');
        console.log('Run "envdir allow" to add a directory.');
      }
    });
}

/**
 * Create the clear command
 */
export function createClearCommand(): Command {
  return new Command('clear')
    .description('Clear the registry or unload environment variables')
    .option('-a, --all', 'Clear entire registry')
    .option('-d, --denied', 'Clear only denied entries')
    .option('-u, --unload', 'Unload all loaded environment variables')
    .option('-f, --force', 'Force without confirmation')
    .action(async (options: { all?: boolean; denied?: boolean; unload?: boolean; force?: boolean }) => {
      const registry = getRegistry();

      if (options.all) {
        if (!options.force) {
          console.log('This will clear the ENTIRE registry.');
          
          const readline = await import('readline');
          const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
          });

          const answer = await new Promise<string>((resolve) => {
            rl.question('Are you sure? [y/N] ', resolve);
          });
          rl.close();

          if (answer.toLowerCase() !== 'y') {
            console.log('Cancelled.');
            process.exit(0);
          }
        }

        await registry.clear();
        logger.success('Registry cleared.');
        return;
      }

      if (options.denied) {
        const count = await registry.clearDenied();
        logger.success(`Cleared ${count} denied entries.`);
        return;
      }

      if (options.unload) {
        const envManager = getEnvManager();
        const dirs = envManager.getLoadedDirectories();
        
        for (const dir of dirs) {
          envManager.unloadForDirectory(dir);
        }
        
        logger.success(`Unloaded ${dirs.length} directories.`);
        return;
      }

      // Default: show help
      console.log('Use one of: --all, --denied, or --unload');
    });
}

/**
 * Create the export command
 */
export function createExportCommand(): Command {
  return new Command('export')
    .description('Export current environment as shell commands')
    .option('-s, --shell <type>', 'Shell type (bash, zsh, fish, sh)', 'bash')
    .option('-c, --comments', 'Include comments')
    .option('-d, --directory <path>', 'Export for specific directory')
    .action(async (options: { shell?: string; comments?: boolean; directory?: string }) => {
      const shellType = (options.shell || 'bash') as ShellType;
      const validShells: ShellType[] = ['bash', 'zsh', 'fish', 'sh'];
      
      if (!validShells.includes(shellType)) {
        logger.error(`Invalid shell type: ${shellType}`);
        console.log(`Valid types: ${validShells.join(', ')}`);
        process.exit(1);
      }

      let output = '';

      if (options.directory) {
        const envManager = getEnvManager();
        const result = await envManager.loadForDirectory(options.directory);
        
        if (!result.success) {
          if (result.errors.length > 0) {
            console.error(result.errors.join('\n'));
          }
          process.exit(1);
        }
      }

      const envManager = getEnvManager();
      output = envManager.exportAsScript(shellType);

      console.log(output);
    });
}

/**
 * Create the hook command
 */
export function createHookCommand(): Command {
  return new Command('hook')
    .description('Generate shell hook for automatic activation')
    .argument('[shell]', 'Shell type (bash, zsh, fish, sh)', 'bash')
    .option('-i, --install', 'Print installation instructions')
    .action((shell: string, options: { install?: boolean }) => {
      const shellType = (shell || 'bash') as ShellType;
      const validShells: ShellType[] = ['bash', 'zsh', 'fish', 'sh'];
      
      if (!validShells.includes(shellType)) {
        logger.error(`Invalid shell type: ${shellType}`);
        console.log(`Valid types: ${validShells.join(', ')}`);
        process.exit(1);
      }

      if (options.install) {
        console.log(ShellHookGenerator.getInstallationInstructions(shellType));
        return;
      }

      const binaryPath = ShellHookGenerator.getBinaryPath();
      const hook = ShellHookGenerator.generate({
        shell: shellType,
        binaryPath,
      });

      console.log(hook);
    });
}

/**
 * Create the check command
 */
export function createCheckCommand(): Command {
  return new Command('check')
    .description('Check if a directory is allowed')
    .argument('[directory]', 'Directory to check (default: current directory)')
    .action(async (directory: string | undefined) => {
      const dirPath = directory || process.cwd();
      const registry = getRegistry();
      const status = await registry.getStatus(dirPath);

      if (status === 'allowed') {
        process.exit(0);
      } else {
        console.log(`Directory not allowed: ${status}`);
        process.exit(1);
      }
    });
}

/**
 * Create the reload command
 */
export function createReloadCommand(): Command {
  return new Command('reload')
    .description('Reload environment for the current directory')
    .option('-v, --verbose', 'Show verbose output')
    .action(async (options: { verbose?: boolean }) => {
      const cwd = process.cwd();
      const envManager = getEnvManager();
      
      const result = await envManager.reloadForDirectory(cwd);
      
      if (result.success) {
        logger.success(`Reloaded environment for: ${cwd}`);
        if (options.verbose && result.loaded.length > 0) {
          console.log(`Loaded ${result.loaded.length} variables:`);
          for (const v of result.loaded) {
            console.log(`  ${v.key}=${v.value}`);
          }
        }
      } else {
        if (result.errors.length > 0) {
          console.error(result.errors.join('\n'));
        }
        process.exit(1);
      }
    });
}

/**
 * Create the watch command
 */
export function createWatchCommand(): Command {
  return new Command('watch')
    .description('Watch directories for .envrc changes')
    .argument('[directories...]', 'Directories to watch (default: current directory)')
    .option('-v, --verbose', 'Show verbose output')
    .action(async (directories: string[], options: { verbose?: boolean }) => {
      const dirs = directories.length > 0 ? directories : [process.cwd()];
      
      console.log(`Watching ${dirs.length} directory(ies) for .envrc changes...`);
      console.log('Press Ctrl+C to stop.\n');

      const envManager = getEnvManager();
      envManager.startWatching(dirs);

      // Handle Ctrl+C
      process.on('SIGINT', () => {
        console.log('\nStopping watcher...');
        envManager.stopWatching();
        process.exit(0);
      });

      // Wait forever
      await new Promise(() => {});
    });
}

/**
 * Create the version command
 */
export function createVersionCommand(): Command {
  return new Command('version')
    .alias('v')
    .description('Show version information')
    .action(() => {
      const packageJson = require('../../package.json');
      console.log(`${packageJson.name} v${packageJson.version}`);
      console.log(`Node: ${process.version}`);
      console.log(`Platform: ${process.platform} ${process.arch}`);
    });
}

/**
 * Create the help command
 */
export function createHelpCommand(): Command {
  return new Command('help')
    .description('Show help information')
    .action(() => {
      printBanner();
      console.log('Usage: envdir <command> [options]\n');
      console.log('Commands:');
      console.log('  allow     Allow .envrc in a directory');
      console.log('  deny      Deny .envrc in a directory');
      console.log('  status    Show status of .envrc files');
      console.log('  clear     Clear registry or unload variables');
      console.log('  export    Export environment as shell commands');
      console.log('  hook      Generate shell hook');
      console.log('  check     Check if directory is allowed');
      console.log('  reload    Reload environment');
      console.log('  watch     Watch for .envrc changes');
      console.log('  version   Show version information');
      console.log('\nOptions:');
      console.log('  -h, --help     Show help');
      console.log('  -v, --version  Show version');
      console.log('\nFor more information, see https://github.com/envdir/envdir');
    });
}

/**
 * Build the complete CLI program
 */
export function buildProgram(): Command {
  const program = new Command();

  program
    .name('envdir')
    .description('Environment variable manager for directories')
    .version('1.0.0');

  // Add all commands
  program
    .addCommand(createAllowCommand())
    .addCommand(createDenyCommand())
    .addCommand(createStatusCommand())
    .addCommand(createClearCommand())
    .addCommand(createExportCommand())
    .addCommand(createHookCommand())
    .addCommand(createCheckCommand())
    .addCommand(createReloadCommand())
    .addCommand(createWatchCommand())
    .addCommand(createVersionCommand())
    .addCommand(createHelpCommand());

  // Handle unknown commands
  program.on('command:*', () => {
    console.error('Invalid command: %s\nSee --help for a list of available commands.', program.args.join(' '));
    process.exit(1);
  });

  return program;
}
