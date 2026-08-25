/**
 * Directory monitoring for environment changes
 */

import { watch } from 'fs';
import { stat } from 'fs/promises';
import { access } from 'fs/promises';
import { dirname, basename } from 'path';
import type { Config } from '../types.js';
import { ENVRC_FILENAME, ENV_FILENAME } from '../types.js';
import { Logger } from '../utils/logger.js';

export interface DirectoryChange {
  type: 'enter' | 'exit' | 'modify';
  path: string;
  timestamp: number;
}

export type DirectoryChangeCallback = (change: DirectoryChange) => void;

export class DirectoryMonitor {
  private config: Config;
  private logger: Logger;
  private currentDirectory = '';
  private watchers: Map<string, ReturnType<typeof watch>> = new Map();
  private callbacks: DirectoryChangeCallback[] = [];
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private lastEnvFileMtime: Map<string, number> = new Map();

  constructor(config: Config, logger: Logger) {
    this.config = config;
    this.logger = logger;
    this.currentDirectory = process.cwd();
  }

  /**
   * Start monitoring
   */
  start(): void {
    if (this.running) return;

    this.running = true;
    this.logger.info('Starting directory monitor', {
      currentDir: this.currentDirectory,
      watchEnabled: this.config.watchEnabled,
      pollInterval: this.config.pollInterval,
    });

    if (this.config.watchEnabled) {
      this.setupWatchers();
    } else {
      this.setupPolling();
    }
  }

  /**
   * Stop monitoring
   */
  stop(): void {
    if (!this.running) return;

    this.running = false;
    this.clearWatchers();
    this.clearPolling();
    this.logger.info('Stopped directory monitor');
  }

  /**
   * Set the current directory
   */
  setCurrentDirectory(path: string): void {
    if (path === this.currentDirectory) return;

    const oldDirectory = this.currentDirectory;
    this.currentDirectory = path;

    this.logger.debug('Directory changed', {
      from: oldDirectory,
      to: path,
    });

    this.notifyChange({
      type: 'exit',
      path: oldDirectory,
      timestamp: Date.now(),
    });

    this.notifyChange({
      type: 'enter',
      path: path,
      timestamp: Date.now(),
    });

    // Refresh watchers for new directory
    if (this.running) {
      this.clearWatchers();
      this.setupWatchers();
    }
  }

  /**
   * Get current directory
   */
  getCurrentDirectory(): string {
    return this.currentDirectory;
  }

  /**
   * Register a callback for directory changes
   */
  onChange(callback: DirectoryChangeCallback): () => void {
    this.callbacks.push(callback);
    return () => {
      const index = this.callbacks.indexOf(callback);
      if (index >= 0) {
        this.callbacks.splice(index, 1);
      }
    };
  }

  /**
   * Setup file watchers
   */
  private setupWatchers(): void {
    const envFiles = [ENVRC_FILENAME, ENV_FILENAME];

    for (const file of envFiles) {
      this.watchFile(file);
    }
  }

  /**
   * Watch a specific file
   */
  private watchFile(filename: string): void {
    const dir = this.currentDirectory;
    const filePath = `${dir}/${filename}`;

    try {
      // Check if file exists first
      access(filePath).then(exists => {
        if (!exists) return;

        const watcher = watch(dir, (eventType, fname) => {
          if (fname === filename) {
            this.logger.debug('Env file changed', {
              type: eventType,
              path: filePath,
            });

            this.notifyChange({
              type: 'modify',
              path: filePath,
              timestamp: Date.now(),
            });

            // Track modification time
            this.trackFileModification(filePath);
          }
        });

        this.watchers.set(filePath, watcher);
        this.trackFileModification(filePath);
      }).catch(() => {
        // File doesn't exist, that's ok
      });
    } catch (error) {
      this.logger.warn('Failed to watch file', {
        path: filePath,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Track file modification time
   */
  private async trackFileModification(filePath: string): Promise<void> {
    try {
      const statResult = await stat(filePath);
      this.lastEnvFileMtime.set(filePath, statResult.mtimeMs);
    } catch {
      // File may not exist
      this.lastEnvFileMtime.delete(filePath);
    }
  }

  /**
   * Clear all watchers
   */
  private clearWatchers(): void {
    for (const [path, watcher] of this.watchers) {
      watcher.close();
      this.logger.debug('Closed watcher', { path });
    }
    this.watchers.clear();
  }

  /**
   * Setup polling for directory changes
   */
  private setupPolling(): void {
    this.pollInterval = setInterval(async () => {
      await this.poll();
    }, this.config.pollInterval);
  }

  /**
   * Clear polling interval
   */
  private clearPolling(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  /**
   * Poll for changes
   */
  private async poll(): Promise<void> {
    const envFiles = [ENVRC_FILENAME, ENV_FILENAME];

    for (const file of envFiles) {
      const filePath = `${this.currentDirectory}/${file}`;
      const lastMtime = this.lastEnvFileMtime.get(filePath);

      try {
        const statResult = await stat(filePath);

        if (lastMtime === undefined) {
          // New file detected
          this.lastEnvFileMtime.set(filePath, statResult.mtimeMs);
          this.notifyChange({
            type: 'modify',
            path: filePath,
            timestamp: Date.now(),
          });
        } else if (statResult.mtimeMs > lastMtime) {
          // File modified
          this.lastEnvFileMtime.set(filePath, statResult.mtimeMs);
          this.notifyChange({
            type: 'modify',
            path: filePath,
            timestamp: Date.now(),
          });
        }
      } catch {
        // File doesn't exist
        if (lastMtime !== undefined) {
          this.lastEnvFileMtime.delete(filePath);
          this.notifyChange({
            type: 'modify',
            path: filePath,
            timestamp: Date.now(),
          });
        }
      }
    }
  }

  /**
   * Notify all callbacks of a change
   */
  private notifyChange(change: DirectoryChange): void {
    for (const callback of this.callbacks) {
      try {
        callback(change);
      } catch (error) {
        this.logger.error('Error in directory change callback', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  /**
   * Check if the monitor is running
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Force check for changes (useful after events)
   */
  async forceCheck(): Promise<void> {
    await this.poll();
  }
}

/**
 * Create a new directory monitor
 */
export function createDirectoryMonitor(config: Config, logger: Logger): DirectoryMonitor {
  return new DirectoryMonitor(config, logger);
}
