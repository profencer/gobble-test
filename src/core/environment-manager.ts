/**
 * EnvironmentManager - Manages loading and unloading environment variables
 * from .envrc files based on directory context
 */

import * as path from 'path';
import { EnvVariable, LoadResult, EnvrcState, AllowDenyStatus } from '../types';
import { EnvrcParser } from './envrc-parser';
import { DirectoryWatcher, DirectoryWatcherOptions } from './directory-watcher';
import { AllowDenyRegistry } from './allow-deny-registry';
import { FileUtils, logger } from '../utils';

/**
 * Configuration options for EnvironmentManager
 */
export interface EnvironmentManagerOptions {
  /** RC file name to look for */
  rcFileName?: string;
  /** Enable automatic loading on directory change */
  autoLoad?: boolean;
  /** Enable watching for file changes */
  watchEnabled?: boolean;
  /** Watcher options */
  watcherOptions?: DirectoryWatcherOptions;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: EnvironmentManagerOptions = {
  rcFileName: '.envrc',
  autoLoad: true,
  watchEnabled: true,
};

/**
 * EnvironmentManager class
 */
export class EnvironmentManager {
  private options: EnvironmentManagerOptions;
  private parser: EnvrcParser;
  private watcher: DirectoryWatcher | null = null;
  private registry: AllowDenyRegistry;
  
  /** Currently loaded environment variables, keyed by directory */
  private loadedVariables: Map<string, EnvVariable[]> = new Map();
  
  /** State of each .envrc file, keyed by directory */
  private envrcStates: Map<string, EnvrcState> = new Map();
  
  /** Original environment before any loading */
  private originalEnv: Record<string, string> = { ...process.env } as Record<string, string>;
  
  /** Environment variables that were set before loading */
  private previousValues: Map<string, string> = new Map();

  /**
   * Create a new EnvironmentManager
   */
  constructor(
    registry: AllowDenyRegistry,
    options: EnvironmentManagerOptions = {}
  ) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.registry = registry;
    this.parser = new EnvrcParser();

    if (this.options.watchEnabled) {
      const watcherOptions = {
        ...this.options.watcherOptions,
        rcFileName: this.options.rcFileName,
      };
      this.watcher = new DirectoryWatcher(watcherOptions);
      this.setupWatcherEvents();
    }
  }

  /**
   * Set up watcher event handlers
   */
  private setupWatcherEvents(): void {
    if (!this.watcher) return;

    this.watcher.on('add', (event) => {
      logger.debug(`New .envrc detected: ${event.path}`);
      this.loadForDirectory(event.directory);
    });

    this.watcher.on('change', (event) => {
      logger.debug(`.envrc changed: ${event.path}`);
      this.reloadForDirectory(event.directory);
    });

    this.watcher.on('unlink', (event) => {
      logger.debug(`.envrc removed: ${event.path}`);
      this.unloadForDirectory(event.directory);
    });

    this.watcher.on('error', (error) => {
      logger.error('Watcher error', error);
    });
  }

  /**
   * Load environment variables for a specific directory
   */
  public async loadForDirectory(dirPath: string): Promise<LoadResult> {
    const normalizedPath = FileUtils.normalizePath(dirPath);
    const rcFilePath = path.join(normalizedPath, this.options.rcFileName ?? '.envrc');

    logger.debug(`Loading .envrc for: ${normalizedPath}`);

    // Check if .envrc exists
    if (!FileUtils.exists(rcFilePath)) {
      return {
        success: false,
        loaded: [],
        unloaded: [],
        errors: [`No .envrc found in: ${normalizedPath}`],
      };
    }

    // Check if directory is allowed
    const status = await this.registry.getStatus(normalizedPath);
    
    if (status === 'denied') {
      logger.debug(`Directory denied: ${normalizedPath}`);
      return {
        success: false,
        loaded: [],
        unloaded: [],
        errors: [`Directory is denied: ${normalizedPath}`],
      };
    }

    // Parse the .envrc file
    this.parser = new EnvrcParser(normalizedPath);
    const parseResult = this.parser.parse(rcFilePath);

    if (!parseResult.success) {
      return {
        success: false,
        loaded: [],
        unloaded: [],
        errors: parseResult.errors,
      };
    }

    // Calculate content hash
    const contentHash = FileUtils.calculateStringHash(parseResult.rawContent);

    // Update registry with new hash if status is pending or different
    if (status === 'pending' || status === 'not_found') {
      await this.registry.setStatus(normalizedPath, 'pending', contentHash);
    } else {
      // Verify hash matches
      const entry = await this.registry.getEntry(normalizedPath);
      if (entry && entry.contentHash !== contentHash) {
        // Content changed, reset to pending
        await this.registry.setStatus(normalizedPath, 'pending', contentHash);
      }
    }

    // Get updated status
    const currentStatus = await this.registry.getStatus(normalizedPath);

    // Store state
    this.envrcStates.set(normalizedPath, {
      directory: normalizedPath,
      filePath: rcFilePath,
      status: currentStatus,
      contentHash,
      lastModified: new Date(),
      variables: new Map(parseResult.variables.map(v => [v.key, v])),
      warnings: parseResult.warnings,
      errors: parseResult.errors,
    });

    // If not allowed, don't load variables
    if (currentStatus !== 'allowed') {
      return {
        success: false,
        loaded: [],
        unloaded: [],
        errors: [`Directory not allowed: ${normalizedPath}. Run 'envdir allow' to allow it.`],
      };
    }

    // Unload previous variables for this directory if any
    this.unloadForDirectory(normalizedPath, false);

    // Load new variables
    return this.loadVariables(normalizedPath, parseResult.variables);
  }

  /**
   * Reload environment variables for a directory
   */
  public async reloadForDirectory(dirPath: string): Promise<LoadResult> {
    const normalizedPath = FileUtils.normalizePath(dirPath);
    
    // First unload current variables
    this.unloadForDirectory(normalizedPath, false);
    
    // Then reload
    return this.loadForDirectory(normalizedPath);
  }

  /**
   * Unload environment variables for a directory
   */
  public unloadForDirectory(dirPath: string, restorePrevious: boolean = true): LoadResult {
    const normalizedPath = FileUtils.normalizePath(dirPath);
    const unloaded: string[] = [];
    const errors: string[] = [];

    const loadedVars = this.loadedVariables.get(normalizedPath);
    
    if (loadedVars) {
      for (const variable of loadedVars) {
        // Check if this variable was previously set
        if (restorePrevious && this.previousValues.has(variable.key)) {
          const previousValue = this.previousValues.get(variable.key);
          if (previousValue !== undefined) {
            process.env[variable.key] = previousValue;
            logger.debug(`Restored previous value for ${variable.key}`);
          }
        } else {
          // Variable wasn't set before, delete it
          delete process.env[variable.key];
        }
        unloaded.push(variable.key);
      }

      this.loadedVariables.delete(normalizedPath);
    }

    // Update state
    const state = this.envrcStates.get(normalizedPath);
    if (state) {
      state.status = 'not_found';
    }

    logger.debug(`Unloaded ${unloaded.length} variables for: ${normalizedPath}`);

    return {
      success: true,
      loaded: [],
      unloaded,
      errors,
    };
  }

  /**
   * Load variables into the environment
   */
  private loadVariables(dirPath: string, variables: EnvVariable[]): LoadResult {
    const loaded: EnvVariable[] = [];
    const errors: string[] = [];

    for (const variable of variables) {
      try {
        // Save current value if not already saved
        if (!this.previousValues.has(variable.key) && process.env[variable.key] !== undefined) {
          this.previousValues.set(variable.key, process.env[variable.key] as string);
        }

        // Set the variable
        process.env[variable.key] = variable.value;
        loaded.push(variable);

        logger.debug(`Set ${variable.key}=${variable.value}${variable.exported ? ' (exported)' : ''}`);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        errors.push(`Failed to set ${variable.key}: ${errorMessage}`);
        logger.error(`Failed to set ${variable.key}`, error instanceof Error ? error : undefined);
      }
    }

    // Store loaded variables
    this.loadedVariables.set(dirPath, loaded);

    // Emit event
    this.emit('loaded', { dirPath, variables: loaded });

    return {
      success: errors.length === 0,
      loaded,
      unloaded: [],
      errors,
    };
  }

  /**
   * Load environment for the current working directory and all parent directories
   */
  public async loadForCwd(): Promise<Map<string, LoadResult>> {
    const results = new Map<string, LoadResult>();
    const hierarchy = FileUtils.findEnvrcHierarchy(process.cwd(), this.options.rcFileName);

    // Start from root and work down
    hierarchy.reverse();

    for (const envrcPath of hierarchy) {
      const dir = path.dirname(envrcPath);
      const result = await this.loadForDirectory(dir);
      results.set(dir, result);
    }

    return results;
  }

  /**
   * Unload environment for the current working directory and all child directories
   */
  public unloadForCwd(): Map<string, LoadResult> {
    const results = new Map<string, LoadResult>();
    const cwd = FileUtils.normalizePath(process.cwd());

    // Get all loaded directories that are children of cwd
    for (const [dirPath] of this.loadedVariables) {
      if (dirPath.startsWith(cwd) || dirPath === cwd) {
        const result = this.unloadForDirectory(dirPath);
        results.set(dirPath, result);
      }
    }

    return results;
  }

  /**
   * Get the state of an .envrc file
   */
  public getState(dirPath: string): EnvrcState | undefined {
    return this.envrcStates.get(FileUtils.normalizePath(dirPath));
  }

  /**
   * Get all loaded variables for a directory
   */
  public getLoadedVariables(dirPath: string): EnvVariable[] {
    return this.loadedVariables.get(FileUtils.normalizePath(dirPath)) || [];
  }

  /**
   * Get all currently loaded directories
   */
  public getLoadedDirectories(): string[] {
    return Array.from(this.loadedVariables.keys());
  }

  /**
   * Start watching directories
   */
  public startWatching(dirPaths?: string[]): void {
    if (!this.watcher) {
      logger.warn('Watcher not enabled');
      return;
    }

    const dirs = dirPaths || [process.cwd()];
    
    for (const dir of dirs) {
      this.watcher.watch(dir);
    }

    logger.info(`Started watching ${dirs.length} directory(ies)`);
  }

  /**
   * Stop watching directories
   */
  public stopWatching(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }

  /**
   * Get the watcher instance
   */
  public getWatcher(): DirectoryWatcher | null {
    return this.watcher;
  }

  /**
   * Restore the original environment
   */
  public restoreOriginalEnv(): void {
    logger.debug('Restoring original environment');
    
    // Unload all loaded variables
    for (const dirPath of [...this.loadedVariables.keys()]) {
      this.unloadForDirectory(dirPath);
    }

    // Restore original environment
    process.env = { ...this.originalEnv };
  }

  /**
   * Get all variables that have been modified from their original values
   */
  public getModifiedVariables(): EnvVariable[] {
    const modified: EnvVariable[] = [];

    for (const [dirPath, vars] of this.loadedVariables) {
      for (const variable of vars) {
        const originalValue = this.originalEnv[variable.key];
        if (originalValue !== variable.value) {
          modified.push({
            ...variable,
            source: dirPath,
          });
        }
      }
    }

    return modified;
  }

  /**
   * Export current environment as a script
   */
  public exportAsScript(shell: 'bash' | 'zsh' | 'fish' = 'bash'): string {
    const lines: string[] = [];
    
    // Add header comment
    lines.push(`# Generated by envdir on ${new Date().toISOString()}`);
    lines.push('');

    // Add each variable
    for (const [dirPath, vars] of this.loadedVariables) {
      lines.push(`# From: ${dirPath}`);
      for (const variable of vars) {
        if (shell === 'fish') {
          lines.push(`set -gx ${variable.key} '${variable.value.replace(/'/g, "'\\''")}'`);
        } else {
          if (variable.exported) {
            lines.push(`export ${variable.key}='${variable.value.replace(/'/g, "'\\''")}'`);
          } else {
            lines.push(`${variable.key}='${variable.value.replace(/'/g, "'\\''")}'`);
          }
        }
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Get a summary of the current environment state
   */
  public getSummary(): {
    loadedDirectories: number;
    loadedVariables: number;
    states: EnvrcState[];
  } {
    return {
      loadedDirectories: this.loadedVariables.size,
      loadedVariables: Array.from(this.loadedVariables.values()).reduce(
        (sum, vars) => sum + vars.length,
        0
      ),
      states: Array.from(this.envrcStates.values()),
    };
  }
}

// Add event emitter capabilities
import { EventEmitter } from 'events';
EnvironmentManager.prototype.emit = EventEmitter.prototype.emit;
EnvironmentManager.prototype.on = EventEmitter.prototype.on;
EnvironmentManager.prototype.off = EventEmitter.prototype.off;
EnvironmentManager.prototype.removeListener = EventEmitter.prototype.removeListener;
EnvironmentManager.prototype.removeAllListeners = EventEmitter.prototype.removeAllListeners;
