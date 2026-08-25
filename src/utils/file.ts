/**
 * File system utilities for Envdir
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { logger } from './logger';

/**
 * File system operations with error handling and logging
 */
export class FileUtils {
  /**
   * Check if a file exists
   */
  public static exists(filePath: string): boolean {
    try {
      return fs.existsSync(filePath);
    } catch (error) {
      logger.error(`Error checking file existence: ${filePath}`, error instanceof Error ? error : undefined);
      return false;
    }
  }

  /**
   * Check if a path is a directory
   */
  public static isDirectory(dirPath: string): boolean {
    try {
      const stats = fs.statSync(dirPath);
      return stats.isDirectory();
    } catch (error) {
      return false;
    }
  }

  /**
   * Check if a path is a file
   */
  public static isFile(filePath: string): boolean {
    try {
      const stats = fs.statSync(filePath);
      return stats.isFile();
    } catch (error) {
      return false;
    }
  }

  /**
   * Read a file and return its contents
   */
  public static readFile(filePath: string): string {
    try {
      return fs.readFileSync(filePath, 'utf-8');
    } catch (error) {
      logger.error(`Error reading file: ${filePath}`, error instanceof Error ? error : undefined);
      throw error;
    }
  }

  /**
   * Write content to a file
   */
  public static writeFile(filePath: string, content: string): void {
    try {
      // Ensure directory exists
      const dir = path.dirname(filePath);
      this.ensureDirectory(dir);
      fs.writeFileSync(filePath, content, 'utf-8');
      logger.debug(`Written file: ${filePath}`);
    } catch (error) {
      logger.error(`Error writing file: ${filePath}`, error instanceof Error ? error : undefined);
      throw error;
    }
  }

  /**
   * Read a file as lines
   */
  public static readLines(filePath: string): string[] {
    const content = this.readFile(filePath);
    return content.split(/\r?\n/);
  }

  /**
   * Ensure a directory exists, creating it if necessary
   */
  public static ensureDirectory(dirPath: string): void {
    try {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true, mode: 0o755 });
        logger.debug(`Created directory: ${dirPath}`);
      }
    } catch (error) {
      logger.error(`Error creating directory: ${dirPath}`, error instanceof Error ? error : undefined);
      throw error;
    }
  }

  /**
   * Create a directory if it doesn't exist
   */
  public static createDirectory(dirPath: string): void {
    this.ensureDirectory(dirPath);
  }

  /**
   * Remove a file
   */
  public static removeFile(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        logger.debug(`Removed file: ${filePath}`);
      }
    } catch (error) {
      logger.error(`Error removing file: ${filePath}`, error instanceof Error ? error : undefined);
      throw error;
    }
  }

  /**
   * Copy a file
   */
  public static copyFile(src: string, dest: string): void {
    try {
      this.ensureDirectory(path.dirname(dest));
      fs.copyFileSync(src, dest);
      logger.debug(`Copied file: ${src} -> ${dest}`);
    } catch (error) {
      logger.error(`Error copying file: ${src} -> ${dest}`, error instanceof Error ? error : undefined);
      throw error;
    }
  }

  /**
   * Get file stats
   */
  public static getStats(filePath: string): fs.Stats | null {
    try {
      return fs.statSync(filePath);
    } catch (error) {
      return null;
    }
  }

  /**
   * Get file modification time
   */
  public static getModificationTime(filePath: string): Date | null {
    const stats = this.getStats(filePath);
    return stats ? stats.mtime : null;
  }

  /**
   * Calculate SHA256 hash of a file
   */
  public static calculateHash(filePath: string): string | null {
    try {
      const content = fs.readFileSync(filePath);
      return crypto.createHash('sha256').update(content).digest('hex');
    } catch (error) {
      logger.error(`Error calculating hash: ${filePath}`, error instanceof Error ? error : undefined);
      return null;
    }
  }

  /**
   * Calculate SHA256 hash of a string
   */
  public static calculateStringHash(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * Find .envrc file in a directory
   */
  public static findEnvrc(dirPath: string, rcFileName: string = '.envrc'): string | null {
    const envrcPath = path.join(dirPath, rcFileName);
    return this.exists(envrcPath) ? envrcPath : null;
  }

  /**
   * Find all .envrc files from current directory up to root
   */
  public static findEnvrcHierarchy(startDir: string, rcFileName: string = '.envrc'): string[] {
    const results: string[] = [];
    let currentDir = path.resolve(startDir);
    const rootDir = path.parse(currentDir).root;

    while (currentDir !== rootDir) {
      const envrcPath = path.join(currentDir, rcFileName);
      if (this.exists(envrcPath)) {
        results.push(envrcPath);
      }
      currentDir = path.dirname(currentDir);
    }

    return results;
  }

  /**
   * Watch a file for changes
   */
  public static watchFile(filePath: string, callback: (eventType: string) => void): fs.FSWatcher {
    return fs.watch(filePath, (eventType) => {
      callback(eventType);
    });
  }

  /**
   * Get the home directory
   */
  public static getHomeDir(): string {
    return process.env['HOME'] || process.env['USERPROFILE'] || '/tmp';
  }

  /**
   * Get the config directory (similar to ~/.config/envdir)
   */
  public static getConfigDir(appName: string = 'envdir'): string {
    const homeDir = this.getHomeDir();
    const configBase = process.env['XDG_CONFIG_HOME'] || path.join(homeDir, '.config');
    return path.join(configBase, appName);
  }

  /**
   * Get the data directory (similar to ~/.local/share/envdir)
   */
  public static getDataDir(appName: string = 'envdir'): string {
    const homeDir = this.getHomeDir();
    const dataBase = process.env['XDG_DATA_HOME'] || path.join(homeDir, '.local', 'share');
    return path.join(dataBase, appName);
  }

  /**
   * Normalize a path for comparison
   */
  public static normalizePath(p: string): string {
    return path.normalize(path.resolve(p));
  }

  /**
   * Get relative path from one directory to another
   */
  public static relativePath(from: string, to: string): string {
    return path.relative(from, to);
  }

  /**
   * Check if a path is absolute
   */
  public static isAbsolutePath(p: string): boolean {
    return path.isAbsolute(p);
  }

  /**
   * Resolve a path relative to a base directory
   */
  public static resolvePath(base: string, relative: string): string {
    return path.resolve(base, relative);
  }

  /**
   * Read and parse JSON file
   */
  public static readJsonFile<T>(filePath: string): T | null {
    try {
      const content = this.readFile(filePath);
      return JSON.parse(content) as T;
    } catch (error) {
      logger.error(`Error reading JSON file: ${filePath}`, error instanceof Error ? error : undefined);
      return null;
    }
  }

  /**
   * Write object as JSON to file
   */
  public static writeJsonFile(filePath: string, data: unknown, pretty: boolean = true): void {
    const content = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
    this.writeFile(filePath, content);
  }

  /**
   * List files in a directory
   */
  public static listFiles(dirPath: string, extension?: string): string[] {
    try {
      let files = fs.readdirSync(dirPath);
      if (extension) {
        files = files.filter(f => f.endsWith(extension));
      }
      return files.map(f => path.join(dirPath, f));
    } catch (error) {
      logger.error(`Error listing files: ${dirPath}`, error instanceof Error ? error : undefined);
      return [];
    }
  }

  /**
   * Recursively list all files in a directory
   */
  public static listFilesRecursive(dirPath: string): string[] {
    const results: string[] = [];

    const walk = (dir: string): void => {
      try {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(fullPath);
          } else if (entry.isFile()) {
            results.push(fullPath);
          }
        }
      } catch (error) {
        logger.debug(`Cannot read directory: ${dir}`);
      }
    };

    walk(dirPath);
    return results;
  }
}
