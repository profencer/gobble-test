/**
 * Core types and interfaces for the Envdir TypeScript application
 * @packageDocumentation
 */

/**
 * Represents an environment variable with its value and metadata
 */
export interface EnvVariable {
  /** The name of the environment variable */
  key: string;
  /** The value of the environment variable */
  value: string;
  /** Whether this variable should be exported to child processes */
  exported: boolean;
  /** The source file where this variable was defined */
  source?: string;
  /** Line number in the source file */
  lineNumber?: number;
}

/**
 * Represents the state of a .envrc file
 */
export interface EnvrcState {
  /** The directory containing the .envrc file */
  directory: string;
  /** Path to the .envrc file */
  filePath: string;
  /** Whether the file is allowed/blocked */
  status: AllowDenyStatus;
  /** Hash of the file content for change detection */
  contentHash: string;
  /** Last modified timestamp */
  lastModified: Date;
  /** Parsed environment variables */
  variables: Map<string, EnvVariable>;
  /** Parsed warnings */
  warnings: string[];
  /** Any errors that occurred during parsing */
  errors: string[];
}

/**
 * Status of a directory's .envrc file
 */
export type AllowDenyStatus = 'allowed' | 'denied' | 'pending' | 'not_found';

/**
 * Represents an entry in the allow/deny registry
 */
export interface RegistryEntry {
  /** The directory path */
  path: string;
  /** The status of this directory */
  status: AllowDenyStatus;
  /** SHA256 hash of the .envrc file content */
  contentHash: string;
  /** When this entry was created */
  createdAt: Date;
  /** When this entry was last updated */
  updatedAt: Date;
  /** User who allowed/denied this entry */
  authorizedBy?: string;
}

/**
 * Result of parsing an .envrc file
 */
export interface ParseResult {
  /** Whether parsing was successful */
  success: boolean;
  /** The parsed environment variables */
  variables: EnvVariable[];
  /** Any warnings encountered */
  warnings: string[];
  /** Any errors encountered */
  errors: string[];
  /** The raw content of the file */
  rawContent: string;
}

/**
 * Configuration for the Envdir application
 */
export interface EnvdirConfig {
  /** Directory for storing configuration and registry */
  configDir: string;
  /** Enable debug logging */
  debug: boolean;
  /** Enable verbose logging */
  verbose: boolean;
  /** Whitelist of allowed commands */
  whitelistCommands: string[];
  /** Blacklist of blocked commands */
  blacklistCommands: string[];
  /** Custom RC file name */
  rcFileName: string;
  /** Path to log file */
  logFile?: string;
  /** Enable/disable specific features */
  features: FeatureFlags;
  /** Shell type for hook generation */
  shellType: ShellType;
}

/**
 * Feature flags for the application
 */
export interface FeatureFlags {
  /** Enable watch mode */
  watchMode: boolean;
  /** Enable auto-allow for certain operations */
  autoAllow: boolean;
  /** Enable path caching */
  pathCaching: boolean;
  /** Enable security warnings */
  securityWarnings: boolean;
}

/**
 * Supported shell types
 */
export type ShellType = 'bash' | 'zsh' | 'fish' | 'sh';

/**
 * Watcher events
 */
export type WatcherEventType = 'add' | 'change' | 'unlink' | 'ready';

/**
 * Event emitted by the directory watcher
 */
export interface WatcherEvent {
  /** Type of event */
  type: WatcherEventType;
  /** Path to the changed file */
  path: string;
  /** The directory containing the file */
  directory: string;
  /** Timestamp of the event */
  timestamp: Date;
}

/**
 * CLI command options
 */
export interface AllowOptions {
  /** Force allow without confirmation */
  force: boolean;
  /** Show verbose output */
  verbose: boolean;
}

export interface DenyOptions {
  /** Force deny without confirmation */
  force: boolean;
  /** Show verbose output */
  verbose: boolean;
}

export interface StatusOptions {
  /** Show detailed information */
  detailed: boolean;
  /** Show JSON output */
  json: boolean;
}

export interface ExportOptions {
  /** Export as shell script */
  shell: ShellType;
  /** Include comments */
  comments: boolean;
}

export interface HookOptions {
  /** Shell type */
  shell: ShellType;
  /** Skip initialization */
  skipInit: boolean;
}

export interface WatchOptions {
  /** Enable verbose output */
  verbose: boolean;
  /** Watch specific directories */
  directories: string[];
}

/**
 * Result of an environment load operation
 */
export interface LoadResult {
  /** Whether the load was successful */
  success: boolean;
  /** Loaded variables */
  loaded: EnvVariable[];
  /** Unloaded variables */
  unloaded: string[];
  /** Errors that occurred */
  errors: string[];
}

/**
 * Represents a path operation (like PATH_add)
 */
export interface PathOperation {
  /** Variable name */
  variable: string;
  /** Path to add */
  path: string;
  /** Prepend or append */
  operation: 'prepend' | 'append';
  /** The directory context */
  directory: string;
}

/**
 * Context for variable expansion
 */
export interface ExpansionContext {
  /** Current working directory */
  cwd: string;
  /** Environment variables */
  env: Record<string, string>;
  /** Variables defined earlier in the same file */
  localVars: Map<string, string>;
}

/**
 * Represents a conditional expression in .envrc
 */
export interface Conditional {
  /** The condition type */
  type: 'if' | 'elif' | 'else' | 'fi';
  /** The condition expression */
  expression?: string;
  /** Whether this condition is active */
  active: boolean;
}

/**
 * Log levels
 */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'trace';

/**
 * Log entry
 */
export interface LogEntry {
  /** Log level */
  level: LogLevel;
  /** Message */
  message: string;
  /** Timestamp */
  timestamp: Date;
  /** Context data */
  context?: Record<string, unknown>;
  /** Error if applicable */
  error?: Error;
}
