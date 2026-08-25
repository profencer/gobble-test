/**
 * direnv-ts - Enterprise-ready directory-based environment management
 *
 * A TypeScript implementation of direnv functionality with enhanced
 * security, configurability, and enterprise features.
 */

// Types re-exports
export type {
  EnvVariable,
  EnvFile,
  DirectoryState,
  DiffResult,
  Config,
  LogLevel,
  LogEntry,
  ApprovalState,
  ApprovalStatus,
  ExportFormat,
  CliCommand,
  ParseResult,
  ParseError,
  ParseWarning,
} from './types.js';

export {
  DEFAULT_CONFIG,
  ENVRC_FILENAME,
  ENV_FILENAME,
  APPROVED_DIR,
} from './types.js';

// Core exports
export { EnvFileParser, createParser } from './core/env-file-parser.js';
export { EnvManager, createEnvManager } from './core/env-manager.js';
export { SecurityManager, createSecurityManager } from './core/security-manager.js';
export { DirectoryMonitor, createDirectoryMonitor } from './core/directory-monitor.js';
export type { DirectoryChange, DirectoryChangeCallback } from './core/directory-monitor.js';

// Utils exports
export { Logger, createLogger } from './utils/logger.js';
export { computeHash, verifyHash, shortHash } from './utils/hash.js';
export {
  computeDiff,
  formatDiffAsShell,
  formatDiffAsJson,
  formatDiffAsText,
  hasChanges,
} from './utils/diff.js';

// Command exports
export { statusCommand } from './commands/status.js';
export { allowCommand } from './commands/allow.js';
export { blockCommand } from './commands/block.js';
export { exportCommand } from './commands/export.js';
export { loadCommand } from './commands/load.js';
export { daemonCommand } from './commands/daemon.js';
export type { DaemonOptions } from './commands/daemon.js';
