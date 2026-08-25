/**
 * Environment variable manager
 */

import { readFile, access, stat } from 'fs/promises';
import { join, dirname, relative } from 'path';
import type {
  EnvVariable,
  EnvFile,
  DirectoryState,
  DiffResult,
  ParseResult,
  Config,
  MapLike,
} from '../types.js';
import { ENVRC_FILENAME, ENV_FILENAME } from '../types.js';
import { EnvFileParser } from './env-file-parser.js';
import { SecurityManager } from './security-manager.js';
import { Logger } from '../utils/logger.js';
import { computeDiff, hasChanges } from '../utils/diff.js';

export class EnvManager {
  private config: Config;
  private logger: Logger;
  private parser: EnvFileParser;
  private securityManager: SecurityManager;

  // Track loaded environments per directory
  private directoryStates: Map<string, DirectoryState> = new Map();
  private currentDirectory = '';
  private globalEnv: Map<string, EnvVariable> = new Map();

  constructor(
    config: Config,
    logger: Logger,
    securityManager: SecurityManager,
    parser?: EnvFileParser
  ) {
    this.config = config;
    this.logger = logger;
    this.securityManager = securityManager;
    this.parser = parser ?? new EnvFileParser();
  }

  /**
   * Get the current working directory
   */
  getCurrentDirectory(): string {
    return this.currentDirectory;
  }

  /**
   * Set the current working directory
   */
  setCurrentDirectory(path: string): void {
    this.currentDirectory = path;
  }

  /**
   * Find .envrc or .env file in a directory
   */
  async findEnvFile(directory: string): Promise<EnvFile | null> {
    // Check .envrc first (direnv priority)
    const envrcPath = join(directory, ENVRC_FILENAME);
    const envPath = join(directory, ENV_FILENAME);

    let filePath: string | null = null;
    let fileType: 'envrc' | 'env' | null = null;

    try {
      await access(envrcPath);
      filePath = envrcPath;
      fileType = 'envrc';
    } catch {
      try {
        await access(envPath);
        filePath = envPath;
        fileType = 'env';
      } catch {
        return null;
      }
    }

    if (!filePath || !fileType) return null;

    try {
      const content = await readFile(filePath, 'utf-8');
      const statResult = await stat(filePath);
      const parseResult = this.parser.parse(content, filePath);

      if (!parseResult.success) {
        this.logger.warn('Failed to parse env file', {
          path: filePath,
          errors: parseResult.errors,
        });
      }

      const variables = this.parser.processVariables(parseResult.variables);

      return {
        path: filePath,
        type: fileType,
        variables,
        hash: this.parser.computeFileHash(content),
        lastModified: statResult.mtimeMs,
      };
    } catch (error) {
      this.logger.error('Failed to read env file', {
        path: filePath,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Load environment from a directory
   */
  async loadFromDirectory(
    directory: string,
    interactive = false
  ): Promise<{ success: boolean; diff?: DiffResult; error?: string }> {
    this.logger.debug('Loading environment from directory', { directory });

    const envFile = await this.findEnvFile(directory);

    if (!envFile) {
      // No env file, unload any previous state
      return this.unloadFromDirectory(directory);
    }

    // Check security/approval status
    const approvalState = this.securityManager.getApprovalState(envFile.path);

    if (approvalState === 'blocked') {
      this.logger.info('Blocked env file, skipping', { path: envFile.path });
      return { success: false, error: `Blocked: ${envFile.path}` };
    }

    if (approvalState === 'pending') {
      if (interactive) {
        // In interactive mode, prompt for approval
        const shouldApprove = await this.promptApproval(envFile);
        if (!shouldApprove) {
          return { success: false, error: 'Not approved' };
        }
      } else {
        this.logger.debug('Pending approval, skipping', { path: envFile.path });
        return { success: false, error: 'Pending approval' };
      }
    }

    // Verify file hasn't been modified since approval
    if (!this.securityManager.verifyFile(envFile.path, await readFile(envFile.path, 'utf-8'))) {
      if (interactive) {
        const shouldApprove = await this.promptApproval(envFile, true);
        if (!shouldApprove) {
          return { success: false, error: 'File modified, not approved' };
        }
      } else {
        return { success: false, error: 'File modified since approval' };
      }
    }

    // Get previous state for this directory
    const previousState = this.directoryStates.get(directory);
    const previousVars = previousState?.loadedVariables ?? new Map();

    // Build new variable map from env file and parent directories
    const newVars = await this.buildVariableMap(directory, envFile);

    // Compute diff
    const diff = computeDiff(
      Object.fromEntries(previousVars),
      Object.fromEntries(newVars)
    );

    // Store current state
    const state: DirectoryState = {
      path: directory,
      envFile,
      loadedVariables: newVars,
      previousVariables: previousVars,
    };
    this.directoryStates.set(directory, state);

    // Update global environment
    this.applyDiff(diff);

    if (hasChanges(diff)) {
      this.logger.info('Environment changed', {
        directory,
        added: diff.added.length,
        removed: diff.removed.length,
        changed: diff.changed.length,
      });
    }

    return { success: true, diff };
  }

  /**
   * Build variable map considering inheritance from parent directories
   */
  private async buildVariableMap(
    directory: string,
    currentEnvFile: EnvFile
  ): Promise<Map<string, EnvVariable>> {
    const vars = new Map<string, EnvVariable>();

    // First, get parent directory variables
    const parentDir = dirname(directory);
    if (parentDir !== directory && parentDir !== '.') {
      const parentState = this.directoryStates.get(parentDir);
      if (parentState) {
        for (const [key, value] of parentState.loadedVariables) {
          vars.set(key, { ...value });
        }
      }
    }

    // Then, override/add with current directory's variables
    for (const variable of currentEnvFile.variables) {
      vars.set(variable.key, variable);
    }

    return vars;
  }

  /**
   * Apply a diff to the environment
   */
  private applyDiff(diff: DiffResult): void {
    // Remove variables
    for (const var_ of diff.removed) {
      this.globalEnv.delete(var_.key);
    }

    // Add/change variables
    for (const var_ of diff.added) {
      this.globalEnv.set(var_.key, var_);
    }

    for (const change of diff.changed) {
      const existing = this.globalEnv.get(change.key);
      if (existing) {
        this.globalEnv.set(change.key, {
          ...existing,
          value: change.newValue,
        });
      }
    }
  }

  /**
   * Unload environment from a directory
   */
  async unloadFromDirectory(directory: string): Promise<{ success: boolean; diff?: DiffResult }> {
    const previousState = this.directoryStates.get(directory);

    if (!previousState) {
      return { success: true };
    }

    // Compute what variables to remove
    const diff: DiffResult = {
      added: [],
      removed: Array.from(previousState.loadedVariables.values()),
      changed: [],
      unchanged: [],
    };

    // Remove from environment
    this.applyDiff(diff);

    // Clear state
    this.directoryStates.delete(directory);

    if (diff.removed.length > 0) {
      this.logger.info('Environment unloaded', {
        directory,
        removed: diff.removed.length,
      });
    }

    return { success: true, diff };
  }

  /**
   * Get all loaded environment variables
   */
  getLoadedVariables(): Map<string, EnvVariable> {
    return new Map(this.globalEnv);
  }

  /**
   * Get variables as a plain object
   */
  getVariablesAsObject(): Record<string, string> {
    const obj: Record<string, string> = {};
    for (const [key, value] of this.globalEnv) {
      obj[key] = value.value;
    }
    return obj;
  }

  /**
   * Get directory states
   */
  getDirectoryStates(): Map<string, DirectoryState> {
    return new Map(this.directoryStates);
  }

  /**
   * Check if a directory has a loaded environment
   */
  hasLoadedEnvironment(directory: string): boolean {
    return this.directoryStates.has(directory);
  }

  /**
   * Prompt user for approval (interactive mode)
   */
  private async promptApproval(envFile: EnvFile, modified = false): Promise<boolean> {
    // In non-interactive mode, this shouldn't be called
    // Subclasses can override for interactive prompts
    this.logger.warn('Approval prompt requested but running non-interactively', {
      path: envFile.path,
    });
    return false;
  }

  /**
   * Clear all loaded environments
   */
  clearAll(): void {
    this.directoryStates.clear();
    this.globalEnv.clear();
    this.logger.info('Cleared all environments');
  }
}

/**
 * Create a new environment manager
 */
export function createEnvManager(
  config: Config,
  logger: Logger,
  securityManager: SecurityManager
): EnvManager {
  return new EnvManager(config, logger, securityManager);
}
