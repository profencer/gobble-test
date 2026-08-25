/**
 * Structured logging utility
 */

import { mkdir } from 'fs/promises';
import { appendFile, writeFile } from 'fs/promises';
import { dirname } from 'path';
import type { LogLevel, LogEntry, Config } from '../types.js';

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  debug: '\x1b[90m',
  info: '\x1b[36m',
  warn: '\x1b[33m',
  error: '\x1b[31m',
};

const RESET = '\x1b[0m';

export class Logger {
  private config: Config;
  private minLevel: LogLevel;

  constructor(config: Config) {
    this.config = config;
    this.minLevel = config.logLevel;
  }

  setLevel(level: LogLevel): void {
    this.minLevel = level;
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.minLevel];
  }

  private formatEntry(entry: LogEntry): string {
    const timestamp = entry.timestamp.toISOString();
    const level = entry.level.toUpperCase().padEnd(5);
    let message = `[${timestamp}] ${level} ${entry.message}`;

    if (entry.context && Object.keys(entry.context).length > 0) {
      message += ` ${JSON.stringify(entry.context)}`;
    }

    return message;
  }

  private createEntry(level: LogLevel, message: string, context?: Record<string, unknown>): LogEntry {
    return {
      timestamp: new Date(),
      level,
      message,
      context,
    };
  }

  async log(level: LogLevel, message: string, context?: Record<string, unknown>): Promise<void> {
    if (!this.shouldLog(level)) {
      return;
    }

    const entry = this.createEntry(level, message, context);
    const formatted = this.formatEntry(entry);

    // Console output with colors
    const color = LEVEL_COLORS[level];
    console.log(`${color}${formatted}${RESET}`);

    // File output
    if (this.config.logFile) {
      try {
        await this.ensureLogDir();
        await appendFile(
          `${this.config.configDir}/${this.config.logFile}`,
          `${formatted}\n`,
        );
      } catch (error) {
        console.error('Failed to write to log file:', error);
      }
    }
  }

  private async ensureLogDir(): Promise<void> {
    try {
      await mkdir(this.config.configDir, { recursive: true });
    } catch {
      // Directory may already exist
    }
  }

  debug(message: string, context?: Record<string, unknown>): Promise<void> {
    return this.log('debug', message, context);
  }

  info(message: string, context?: Record<string, unknown>): Promise<void> {
    return this.log('info', message, context);
  }

  warn(message: string, context?: Record<string, unknown>): Promise<void> {
    return this.log('warn', message, context);
  }

  error(message: string, context?: Record<string, unknown>): Promise<void> {
    return this.log('error', message, context);
  }

  async clearLog(): Promise<void> {
    const logPath = `${this.config.configDir}/${this.config.logFile}`;
    try {
      await writeFile(logPath, '');
    } catch {
      // Ignore errors
    }
  }

  async rotateLog(maxSize: number = 10 * 1024 * 1024): Promise<boolean> {
    const logPath = `${this.config.configDir}/${this.config.logFile}`;

    try {
      const Bun = await import('bun');
      const file = Bun.file(logPath);
      const stat = await file.stat();

      if (stat.size > maxSize) {
        const rotatedPath = `${logPath}.${Date.now()}`;
        const content = await file.text();
        await Bun.write(rotatedPath, content);
        await this.clearLog();
        return true;
      }
    } catch {
      // File may not exist yet
    }

    return false;
  }
}

/**
 * Create a logger instance with default configuration
 */
export function createLogger(config: Config): Logger {
  return new Logger(config);
}
