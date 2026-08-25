/**
 * DirectoryWatcher - Monitors directories for .envrc file changes
 * Uses chokidar for cross-platform file watching
 */

import * as chokidar from 'chokidar';
import * as path from 'path';
import { EventEmitter } from 'events';
import { WatcherEvent, WatcherEventType } from '../types';
import { FileUtils, logger } from '../utils';

/**
 * Configuration options for the directory watcher
 */
export interface DirectoryWatcherOptions {
  /** Watch subdirectories recursively */
  recursive?: boolean;
  /** Ignore patterns */
  ignored?: string[];
  /** Polling interval for file system polling (in ms) */
  pollingInterval?: number;
  /** Use polling instead of native watchers */
  usePolling?: boolean;
  /** Wait for initial scan before emitting events */
  awaitReady?: boolean;
  /** RC file name to watch */
  rcFileName?: string;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: DirectoryWatcherOptions = {
  recursive: true,
  ignored: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**'],
  pollingInterval: 100,
  usePolling: false,
  awaitReady: true,
  rcFileName: '.envrc',
};

/**
 * DirectoryWatcher class for monitoring .envrc files
 */
export class DirectoryWatcher extends EventEmitter {
  private watcher: chokidar.FSWatcher | null = null;
  private watchedPaths: Set<string> = new Set();
  private options: DirectoryWatcherOptions;
  private isReady: boolean = false;
  private readyPromise: Promise<void> | null = null;
  private resolveReady: (() => void) | null = null;
  private rcFileName: string;

  /**
   * Create a new DirectoryWatcher
   */
  constructor(options: DirectoryWatcherOptions = {}) {
    super();
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.rcFileName = this.options.rcFileName ?? DEFAULT_OPTIONS.rcFileName ?? '.envrc';
    
    this.readyPromise = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
  }

  /**
   * Watch a directory for .envrc changes
   */
  public watch(dirPath: string): void {
    const normalizedPath = FileUtils.normalizePath(dirPath);
    
    if (this.watchedPaths.has(normalizedPath)) {
      logger.debug(`Already watching: ${normalizedPath}`);
      return;
    }

    logger.debug(`Starting to watch: ${normalizedPath}`);
    this.watchedPaths.add(normalizedPath);

    // Build the glob pattern for .envrc files
    const globPattern = path.join(normalizedPath, '**', this.rcFileName);
    
    // Initialize watcher if not already done
    if (!this.watcher) {
      this.initializeWatcher();
    }

    // Add the glob pattern to the watcher
    this.watcher?.add(globPattern);
  }

  /**
   * Stop watching a directory
   */
  public unwatch(dirPath: string): void {
    const normalizedPath = FileUtils.normalizePath(dirPath);
    
    if (!this.watchedPaths.has(normalizedPath)) {
      return;
    }

    logger.debug(`Stopping watch: ${normalizedPath}`);
    this.watchedPaths.delete(normalizedPath);

    // Build the glob pattern
    const globPattern = path.join(normalizedPath, '**', this.rcFileName);
    this.watcher?.unwatch(globPattern);
  }

  /**
   * Stop watching all directories
   */
  public unwatchAll(): void {
    logger.debug('Stopping all watches');
    this.watchedPaths.clear();
    this.watcher?.close();
    this.watcher = null;
    this.isReady = false;
  }

  /**
   * Initialize the chokidar watcher
   */
  private initializeWatcher(): void {
    const chokidarOptions: chokidar.WatchOptions = {
      persistent: true,
      ignoreInitial: !this.options.awaitReady,
      followSymlinks: false,
      depth: this.options.recursive ? undefined : 0,
      awaitWriteFinish: {
        stabilityThreshold: 100,
        pollInterval: this.options.pollingInterval,
      },
      ignored: this.options.ignored || [],
      usePolling: this.options.usePolling || false,
    };

    this.watcher = chokidar.watch([], chokidarOptions);

    // Set up event handlers
    this.watcher
      .on('add', (filePath) => this.handleEvent('add', filePath))
      .on('change', (filePath) => this.handleEvent('change', filePath))
      .on('unlink', (filePath) => this.handleEvent('unlink', filePath))
      .on('ready', () => this.handleReady())
      .on('error', (error) => this.handleError(error))
      .on('warning', (warning) => this.handleWarning(warning));
  }

  /**
   * Handle a file system event
   */
  private handleEvent(eventType: WatcherEventType, filePath: string): void {
    // Ensure this is a .envrc file
    if (!filePath.endsWith(this.rcFileName)) {
      return;
    }

    const directory = path.dirname(filePath);
    const event: WatcherEvent = {
      type: eventType,
      path: filePath,
      directory,
      timestamp: new Date(),
    };

    logger.debug(`File system event: ${eventType} - ${filePath}`);

    // Emit the event
    this.emit('event', event);
    
    // Also emit specific events
    this.emit(eventType, event);

    // If awaitReady is false and we haven't emitted ready yet
    if (!this.options.awaitReady && !this.isReady) {
      this.isReady = true;
      this.resolveReady?.();
    }
  }

  /**
   * Handle the ready event
   */
  private handleReady(): void {
    logger.debug('File watcher ready');
    this.isReady = true;
    this.emit('ready');
    this.resolveReady?.();
  }

  /**
   * Handle errors from the watcher
   */
  private handleError(error: Error): void {
    logger.error('File watcher error', error);
    this.emit('error', error);
  }

  /**
   * Handle warnings from the watcher
   */
  private handleWarning(warning: Error): void {
    logger.debug(`File watcher warning: ${warning.message}`);
    this.emit('warning', warning);
  }

  /**
   * Wait for the watcher to be ready
   */
  public async waitForReady(): Promise<void> {
    if (this.isReady) {
      return;
    }
    return this.readyPromise || Promise.resolve();
  }

  /**
   * Check if the watcher is ready
   */
  public isWatcherReady(): boolean {
    return this.isReady;
  }

  /**
   * Get all watched paths
   */
  public getWatchedPaths(): string[] {
    return Array.from(this.watchedPaths);
  }

  /**
   * Get the watched file paths
   */
  public getWatchedFiles(): string[] {
    if (!this.watcher) {
      return [];
    }
    const watched = this.watcher.getWatched();
    const files: string[] = [];
    
    for (const [dir, fileList] of Object.entries(watched)) {
      for (const file of fileList) {
        if (file === this.rcFileName) {
          files.push(path.join(dir, file));
        }
      }
    }
    
    return files;
  }

  /**
   * Force refresh the watcher
   */
  public async refresh(): Promise<void> {
    logger.debug('Refreshing file watcher');
    this.unwatchAll();
    this.initializeWatcher();
    
    // Re-add all paths
    for (const dirPath of this.watchedPaths) {
      const globPattern = path.join(dirPath, '**', this.rcFileName);
      this.watcher?.add(globPattern);
    }
  }

  /**
   * Check if a directory is being watched
   */
  public isWatching(dirPath: string): boolean {
    return this.watchedPaths.has(FileUtils.normalizePath(dirPath));
  }

  /**
   * Close the watcher
   */
  public close(): void {
    logger.debug('Closing file watcher');
    this.unwatchAll();
    this.removeAllListeners();
  }
}
