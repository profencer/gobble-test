/**
 * Logger utility for application-wide logging
 */

import { Signale } from 'signale';
import { LogLevel, LogEntry } from '../types';

/**
 * Custom logger class that wraps Signale with additional features
 */
export class Logger {
  private signale: Signale;
  private logLevel: LogLevel;
  private logs: LogEntry[] = [];
  private maxLogs: number = 1000;
  private timestamps: boolean = true;

  private static instance: Logger;

  /**
   * Get the singleton instance of the logger
   */
  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  /**
   * Create a new Logger instance
   */
  constructor() {
    this.signale = new Signale({
      types: {
        trace: {
          badge: 'TRACE',
          color: 'gray',
          label: 'Trace',
        },
        debug: {
          badge: 'DEBUG',
          color: 'cyan',
          label: 'Debug',
        },
      },
      config: {
        displayTimestamp: true,
        displayDate: false,
      },
    });
    this.logLevel = this.getLogLevelFromEnv();
  }

  /**
   * Get log level from environment variable
   */
  private getLogLevelFromEnv(): LogLevel {
    const envLevel = process.env['ENVDIR_LOG_LEVEL']?.toLowerCase();
    switch (envLevel) {
      case 'trace':
        return 'trace';
      case 'debug':
        return 'debug';
      case 'info':
        return 'info';
      case 'warn':
        return 'warn';
      case 'error':
        return 'error';
      default:
        return 'info';
    }
  }

  /**
   * Set the log level
   */
  public setLogLevel(level: LogLevel): void {
    this.logLevel = level;
  }

  /**
   * Check if a level should be logged based on current log level
   */
  private shouldLog(level: LogLevel): boolean {
    const levels: LogLevel[] = ['trace', 'debug', 'info', 'warn', 'error'];
    const currentIndex = levels.indexOf(this.logLevel);
    const targetIndex = levels.indexOf(level);
    return targetIndex <= currentIndex;
  }

  /**
   * Add a log entry to the log history
   */
  private addLogEntry(level: LogLevel, message: string, context?: Record<string, unknown>, error?: Error): void {
    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date(),
      context,
      error,
    };

    this.logs.push(entry);

    // Trim logs if exceeding max
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(-this.maxLogs);
    }
  }

  /**
   * Log a trace message
   */
  public trace(message: string, context?: Record<string, unknown>): void {
    if (this.shouldLog('trace')) {
      this.signale.trace(message, context || '');
      this.addLogEntry('trace', message, context);
    }
  }

  /**
   * Log a debug message
   */
  public debug(message: string, context?: Record<string, unknown>): void {
    if (this.shouldLog('debug')) {
      this.signale.debug(message, context || '');
      this.addLogEntry('debug', message, context);
    }
  }

  /**
   * Log an info message
   */
  public info(message: string, context?: Record<string, unknown>): void {
    if (this.shouldLog('info')) {
      this.signale.info(message, context || '');
      this.addLogEntry('info', message, context);
    }
  }

  /**
   * Log a success message
   */
  public success(message: string, context?: Record<string, unknown>): void {
    if (this.shouldLog('info')) {
      this.signale.success(message, context || '');
      this.addLogEntry('info', message, context);
    }
  }

  /**
   * Log a warning message
   */
  public warn(message: string, context?: Record<string, unknown>): void {
    if (this.shouldLog('warn')) {
      this.signale.warn(message, context || '');
      this.addLogEntry('warn', message, context);
    }
  }

  /**
   * Log an error message
   */
  public error(message: string, error?: Error): void {
    if (this.shouldLog('error')) {
      if (error) {
        this.signale.error(message, error);
      } else {
        this.signale.error(message);
      }
      this.addLogEntry('error', message, undefined, error);
    }
  }

  /**
   * Log a fatal error and exit
   */
  public fatal(message: string, error?: Error): never {
    this.signale.fatal(message, error || '');
    this.addLogEntry('error', message, undefined, error);
    process.exit(1);
  }

  /**
   * Log a pending/waiting message
   */
  public pending(message: string, context?: Record<string, unknown>): void {
    if (this.shouldLog('info')) {
      this.signale.pending(message, context || '');
    }
  }

  /**
   * Log with a custom scope
   */
  public scope(name: string): Signale {
    return this.signale.scope(name);
  }

  /**
   * Log a boxed message
   */
  public box(message: string, context?: Record<string, unknown>): void {
    this.signale.box(message, context || '');
  }

  /**
   * Log a complete/completed task
   */
  public complete(message: string, context?: Record<string, unknown>): void {
    this.signale.complete(message, context || '');
  }

  /**
   * Get all log entries
   */
  public getLogs(): LogEntry[] {
    return [...this.logs];
  }

  /**
   * Clear the log history
   */
  public clearLogs(): void {
    this.logs = [];
  }

  /**
   * Enable/disable timestamps
   */
  public setTimestamps(enabled: boolean): void {
    this.timestamps = enabled;
    this.signale.config.displayTimestamp = enabled;
  }

  /**
   * Time an operation
   */
  public async time<T>(label: string, fn: () => Promise<T>): Promise<T> {
    this.debug(`Starting: ${label}`);
    const start = Date.now();
    try {
      const result = await fn();
      const duration = Date.now() - start;
      this.debug(`Completed: ${label} (${duration}ms)`);
      return result;
    } catch (error) {
      const duration = Date.now() - start;
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.error(`Failed: ${label} after ${duration}ms - ${errorMessage}`);
      throw error;
    }
  }

  /**
   * Time a synchronous operation
   */
  public timeSync<T>(label: string, fn: () => T): T {
    this.debug(`Starting: ${label}`);
    const start = Date.now();
    try {
      const result = fn();
      const duration = Date.now() - start;
      this.debug(`Completed: ${label} (${duration}ms)`);
      return result;
    } catch (error) {
      const duration = Date.now() - start;
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.error(`Failed: ${label} after ${duration}ms - ${errorMessage}`);
      throw error;
    }
  }
}

// Export a convenience instance
export const logger = Logger.getInstance();
