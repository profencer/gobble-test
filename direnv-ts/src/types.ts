/**
 * Core type definitions for direnv-ts
 */

export type ApprovalStatus = 'approved' | 'pending' | 'blocked';

export interface EnvVariable {
  key: string;
  value: string;
  source: string;
  line?: number;
}

export interface EnvFile {
  path: string;
  type: 'envrc' | 'env';
  variables: EnvVariable[];
  hash: string;
  lastModified: number;
}

export interface ApprovalState {
  hash: string;
  status: ApprovalStatus;
  path: string;
  approvedAt: number;
  approvedBy?: string;
}

export interface DirectoryState {
  path: string;
  envFile: EnvFile | null;
  loadedVariables: Map<string, EnvVariable>;
  previousVariables: Map<string, EnvVariable>;
}

export interface Config {
  configDir: string;
  logLevel: LogLevel;
  pollInterval: number;
  watchEnabled: boolean;
  autoLoad: boolean;
  approvalStore: string;
  logFile: string;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: Date;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
}

export interface ParseResult {
  success: boolean;
  variables: EnvVariable[];
  errors: ParseError[];
  warnings: ParseWarning[];
}

export interface ParseError {
  line: number;
  message: string;
  content: string;
}

export interface ParseWarning {
  line: number;
  message: string;
  content: string;
}

export interface DiffResult {
  added: EnvVariable[];
  removed: EnvVariable[];
  changed: Array<{
    key: string;
    oldValue: string;
    newValue: string;
  }>;
  unchanged: EnvVariable[];
}

export type ExportFormat = 'shell' | 'json' | 'export' | 'json-full';

export interface ExportOptions {
  format: ExportFormat;
  includeSource?: boolean;
  prefix?: string;
}

export interface CliOptions {
  command: CliCommand;
  args: string[];
  verbose: boolean;
  quiet: boolean;
  config?: Partial<Config>;
}

export type CliCommand =
  | 'status'
  | 'allow'
  | 'block'
  | 'export'
  | 'load'
  | 'unload'
  | 'diff'
  | 'edit'
  | 'revoke'
  | 'daemon'
  | 'help'
  | 'version';

export interface DaemonOptions {
  stdout: boolean;
  stderr: boolean;
  pidFile?: string;
  parentPid?: number;
}

export interface ApprovalRequest {
  path: string;
  hash: string;
  content: string;
  isNew: boolean;
  wasModified: boolean;
}

export interface ApprovalResponse {
  path: string;
  approved: boolean;
  reason?: string;
}

export const DEFAULT_CONFIG: Config = {
  configDir: `${process.env.HOME}/.config/direnv-ts`,
  logLevel: 'info',
  pollInterval: 1000,
  watchEnabled: true,
  autoLoad: true,
  approvalStore: 'approved.json',
  logFile: 'direnv.log',
};

export const ENVRC_FILENAME = '.envrc';
export const ENV_FILENAME = '.env';
export const APPROVED_DIR = '.direnv-approved';
