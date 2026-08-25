/**
 * EnvrcParser - Parses .envrc files with support for:
 * - Variable export: export VAR=value
 * - Path operations: PATH_add, PATH_prepend
 * - Source commands: source .env
 * - Comments: # comment
 * - Variable expansion: $VAR, ${VAR}
 * - Conditional logic: if, then, else, fi
 * - Functions: dotenv_load, etc.
 */

import * as path from 'path';
import * as os from 'os';
import { EnvVariable, ParseResult, ExpansionContext, Conditional } from '../types';
import { FileUtils, logger } from '../utils';

/**
 * Represents a parsed line from .envrc
 */
interface ParsedLine {
  /** The original line content */
  raw: string;
  /** The trimmed line content */
  trimmed: string;
  /** Line number */
  lineNumber: number;
  /** Type of line */
  type: LineType;
}

/**
 * Types of lines in .envrc
 */
type LineType = 
  | 'empty' 
  | 'comment' 
  | 'export' 
  | 'variable' 
  | 'path_add' 
  | 'path_prepend' 
  | 'source' 
  | 'dotenv_load' 
  | 'if' 
  | 'elif' 
  | 'else' 
  | 'fi' 
  | 'layout' 
  | 'watch_file' 
  | 'require' 
  | 'semver' 
  | 'random' 
  | 'log_status' 
  | '警告'  // Japanese warning
  | '警告'  // Japanese warning (alternate)
  | 'unknown';

/**
 * Regular expressions for parsing
 */
const REGEX = {
  // Variable assignment: VAR=value or VAR="value" or VAR='value'
  VARIABLE: /^([a-zA-Z_][a-zA-Z0-9_]*)=(.*)$/,
  
  // Export: export VAR or export VAR=value
  EXPORT: /^export\s+([a-zA-Z_][a-zA-Z0-9_]*(?:\[.*\])?)(?:=(.*))?$/,
  
  // PATH operations
  PATH_ADD: /^PATH(?:_ADD|_add)\s+(.*)$/,
  PATH_PREPEND: /^PATH(?:_PREPEND|_prepend)\s+(.*)$/,
  
  // Source command: source file [args...]
  SOURCE: /^source\s+(.+)$/,
  
  // Dotenv load: dotenv_load or dotenv_load file
  DOTENV_LOAD: /^dotenv(?:_load)?\s*(.*)?$/,
  
  // Layout commands: layout python, layout node, etc.
  LAYOUT: /^layout\s+(\w+)(?:\s+(.*))?$/,
  
  // Conditional statements
  IF: /^if\s+(.+)$/,
  ELIF: /^elif\s+(.+)$/,
  ELSE: /^else$/,
  FI: /^fi$/,
  
  // Watch file
  WATCH_FILE: /^watch_file\s+(.+)$/,
  
  // Require command
  REQUIRE: /^require\s+(.+)$/,
  
  // Semver check
  SEMVER: /^semver\s+(?:(\w+)\s+)?(\d+\.\d+\.\d+)$/,
  
  // Random truthy/falsy
  RANDOM: /^random\s+(\d+)\s+(\d+)$/,
  
  // Log status
  LOG_STATUS: /^log_status\s+(.+)$/,
  
  // Comments
  COMMENT: /^\s*#/,
  
  // Empty line
  EMPTY: /^\s*$/,
  
  // Variable expansion: $VAR, ${VAR}, ${VAR:-default}
  VARIABLE_EXPANSION: /\$\{([a-zA-Z_][a-zA-Z0-9_]*)(?::-([^}]*))?\}/g,
  SIMPLE_VARIABLE: /\$([a-zA-Z_][a-zA-Z0-9_]*)/g,
};

/**
 * EnvrcParser class
 */
export class EnvrcParser {
  private cwd: string;
  private context: ExpansionContext;
  private conditionals: Conditional[] = [];
  private warnings: string[] = [];
  private errors: string[] = [];

  constructor(cwd: string = process.cwd()) {
    this.cwd = cwd;
    this.context = {
      cwd,
      env: { ...process.env } as Record<string, string>,
      localVars: new Map(),
    };
  }

  /**
   * Parse a .envrc file and return the environment variables
   */
  public parse(filePath: string): ParseResult {
    this.warnings = [];
    this.errors = [];
    this.conditionals = [];
    this.context.localVars.clear();

    try {
      if (!FileUtils.exists(filePath)) {
        return {
          success: false,
          variables: [],
          warnings: this.warnings,
          errors: [`File not found: ${filePath}`],
          rawContent: '',
        };
      }

      const rawContent = FileUtils.readFile(filePath);
      const lines = rawContent.split(/\r?\n/);
      const variables: EnvVariable[] = [];

      // Update context with the directory of the .envrc file
      this.context.cwd = path.dirname(path.resolve(filePath));

      for (let i = 0; i < lines.length; i++) {
        const lineNumber = i + 1;
        const line = lines[i];
        
        try {
          const parsedLine = this.parseLine(line, lineNumber);
          const vars = this.processLine(parsedLine, filePath);
          variables.push(...vars);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          this.errors.push(`Line ${lineNumber}: ${errorMessage}`);
        }
      }

      return {
        success: this.errors.length === 0,
        variables,
        warnings: this.warnings,
        errors: this.errors,
        rawContent,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`Error parsing ${filePath}: ${errorMessage}`);
      return {
        success: false,
        variables: [],
        warnings: this.warnings,
        errors: [errorMessage],
        rawContent: '',
      };
    }
  }

  /**
   * Parse a single line and determine its type
   */
  private parseLine(line: string, lineNumber: number): ParsedLine {
    const trimmed = line.trim();
    const raw = line;

    // Empty line
    if (REGEX.EMPTY.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'empty' };
    }

    // Comment
    if (REGEX.COMMENT.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'comment' };
    }

    // Export
    if (REGEX.EXPORT.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'export' };
    }

    // PATH_add
    if (REGEX.PATH_ADD.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'path_add' };
    }

    // PATH_prepend
    if (REGEX.PATH_PREPEND.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'path_prepend' };
    }

    // Source
    if (REGEX.SOURCE.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'source' };
    }

    // Dotenv load
    if (REGEX.DOTENV_LOAD.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'dotenv_load' };
    }

    // Layout
    if (REGEX.LAYOUT.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'layout' };
    }

    // Conditional statements
    if (REGEX.IF.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'if' };
    }
    if (REGEX.ELIF.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'elif' };
    }
    if (REGEX.ELSE.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'else' };
    }
    if (REGEX.FI.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'fi' };
    }

    // Watch file
    if (REGEX.WATCH_FILE.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'watch_file' };
    }

    // Require
    if (REGEX.REQUIRE.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'require' };
    }

    // Semver
    if (REGEX.SEMVER.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'semver' };
    }

    // Random
    if (REGEX.RANDOM.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'random' };
    }

    // Log status
    if (REGEX.LOG_STATUS.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'log_status' };
    }

    // Variable assignment
    if (REGEX.VARIABLE.test(trimmed)) {
      return { raw, trimmed, lineNumber, type: 'variable' };
    }

    return { raw, trimmed, lineNumber, type: 'unknown' };
  }

  /**
   * Process a parsed line and extract environment variables
   */
  private processLine(parsedLine: ParsedLine, sourceFile: string): EnvVariable[] {
    const { raw, trimmed, lineNumber, type } = parsedLine;
    const variables: EnvVariable[] = [];

    // Skip processing if inside an inactive conditional
    if (this.isInInactiveConditional()) {
      return variables;
    }

    switch (type) {
      case 'empty':
      case 'comment':
        // No-op
        break;

      case 'export': {
        const match = trimmed.match(REGEX.EXPORT);
        if (match) {
          const varName = match[1] ?? '';
          const varValue = match[2] ?? this.context.env[varName] || '';
          const expandedValue = this.expandVariables(varValue);
          variables.push({
            key: varName,
            value: expandedValue,
            exported: true,
            source: sourceFile,
            lineNumber,
          });
          this.context.localVars.set(varName, expandedValue);
        }
        break;
      }

      case 'variable': {
        const match = trimmed.match(REGEX.VARIABLE);
        if (match) {
          const varName = match[1] ?? '';
          const varValue = match[2] ?? '';
          const expandedValue = this.expandVariables(varValue);
          variables.push({
            key: varName,
            value: expandedValue,
            exported: false,
            source: sourceFile,
            lineNumber,
          });
          this.context.localVars.set(varName, expandedValue);
        }
        break;
      }

      case 'path_add': {
        const match = trimmed.match(REGEX.PATH_ADD);
        if (match) {
          const addPath = this.expandVariables(match[1] ?? '');
          const resolvedPath = path.resolve(this.context.cwd, addPath);
          const currentPath = this.context.env['PATH'] || '';
          const newPath = currentPath ? `${resolvedPath}:${currentPath}` : resolvedPath;
          variables.push({
            key: 'PATH',
            value: newPath,
            exported: true,
            source: sourceFile,
            lineNumber,
          });
          this.context.localVars.set('PATH', newPath);
        }
        break;
      }

      case 'path_prepend': {
        const match = trimmed.match(REGEX.PATH_PREPEND);
        if (match) {
          const addPath = this.expandVariables(match[1] ?? '');
          const resolvedPath = path.resolve(this.context.cwd, addPath);
          const currentPath = this.context.env['PATH'] || '';
          const newPath = currentPath ? `${resolvedPath}:${currentPath}` : resolvedPath;
          variables.push({
            key: 'PATH',
            value: newPath,
            exported: true,
            source: sourceFile,
            lineNumber,
          });
          this.context.localVars.set('PATH', newPath);
        }
        break;
      }

      case 'source': {
        const match = trimmed.match(REGEX.SOURCE);
        if (match) {
          const sourcePath = this.expandVariables(match[1] ?? '');
          const resolvedPath = path.resolve(this.context.cwd, sourcePath);
          try {
            const sourcedContent = FileUtils.readFile(resolvedPath);
            const sourcedVars = this.parseInlineEnv(sourcedContent, sourceFile);
            variables.push(...sourcedVars);
          } catch (error) {
            this.warnings.push(`Line ${lineNumber}: Could not source file: ${resolvedPath}`);
          }
        }
        break;
      }

      case 'dotenv_load': {
        const match = trimmed.match(REGEX.DOTENV_LOAD);
        if (match) {
          const dotenvPath = match[1]?.trim() || '.env';
          const resolvedPath = path.resolve(this.context.cwd, dotenvPath);
          try {
            const dotenvContent = FileUtils.readFile(resolvedPath);
            const dotenvVars = this.parseInlineEnv(dotenvContent, sourceFile);
            variables.push(...dotenvVars);
          } catch (error) {
            this.warnings.push(`Line ${lineNumber}: Could not load dotenv: ${resolvedPath}`);
          }
        }
        break;
      }

      case 'if': {
        const match = trimmed.match(REGEX.IF);
        if (match) {
          const condition = this.evaluateCondition(match[1] ?? '');
          this.conditionals.push({
            type: 'if',
            expression: match[1] ?? '',
            active: condition,
          });
        }
        break;
      }

      case 'elif': {
        const match = trimmed.match(REGEX.ELIF);
        if (match) {
          // Mark previous conditional as no longer active
          const lastConditional = this.conditionals[this.conditionals.length - 1];
          if (lastConditional && !lastConditional.active) {
            const condition = this.evaluateCondition(match[1] ?? '');
            lastConditional.expression = match[1] ?? '';
            lastConditional.active = condition;
          } else if (lastConditional) {
            lastConditional.active = false;
          }
        }
        break;
      }

      case 'else': {
        const lastConditional = this.conditionals[this.conditionals.length - 1];
        if (lastConditional) {
          lastConditional.active = !lastConditional.active;
        }
        break;
      }

      case 'fi': {
        this.conditionals.pop();
        break;
      }

      case 'layout': {
        // Layout commands are informational - we record them but don't process
        const match = trimmed.match(REGEX.LAYOUT);
        if (match) {
          const layoutType = match[1] ?? '';
          this.warnings.push(`Line ${lineNumber}: Layout '${layoutType}' detected - may require special handling`);
        }
        break;
      }

      case 'watch_file': {
        // Watch files are handled by the watcher, not by the parser
        this.warnings.push(`Line ${lineNumber}: watch_file detected - handled by file watcher`);
        break;
      }

      case 'require': {
        const match = trimmed.match(REGEX.REQUIRE);
        if (match) {
          const command = match[1]?.trim() ?? '';
          if (!this.commandExists(command)) {
            this.errors.push(`Line ${lineNumber}: Required command not found: ${command}`);
          }
        }
        break;
      }

      case 'semver': {
        const match = trimmed.match(REGEX.SEMVER);
        if (match) {
          const versionVar = match[1] ?? 'VERSION';
          const required = match[2] ?? '';
          const actual = this.context.env[versionVar] || '';
          if (!this.satisfiesSemver(actual, required)) {
            this.warnings.push(`Line ${lineNumber}: Version ${actual} does not satisfy requirement ${required}`);
          }
        }
        break;
      }

      case 'random': {
        const match = trimmed.match(REGEX.RANDOM);
        if (match) {
          const min = parseInt(match[1] ?? '0', 10);
          const max = parseInt(match[2] ?? '100', 10);
          const randomValue = Math.floor(Math.random() * (max - min + 1)) + min;
          variables.push({
            key: 'RANDOM',
            value: String(randomValue),
            exported: true,
            source: sourceFile,
            lineNumber,
          });
        }
        break;
      }

      case 'log_status': {
        const match = trimmed.match(REGEX.LOG_STATUS);
        if (match) {
          const message = this.expandVariables(match[1] ?? '');
          logger.info(`[envdir] ${message}`);
        }
        break;
      }

      case 'unknown': {
        this.warnings.push(`Line ${lineNumber}: Unknown command: ${trimmed}`);
        break;
      }
    }

    return variables;
  }

  /**
   * Expand variables in a string
   */
  private expandVariables(str: string): string {
    let expanded = str;

    // Handle ${VAR:-default} syntax
    expanded = expanded.replace(REGEX.VARIABLE_EXPANSION, (match, varName, defaultValue) => {
      const value = this.context.localVars.get(varName) ?? this.context.env[varName];
      if (value !== undefined) {
        return value;
      }
      return defaultValue ?? '';
    });

    // Handle $VAR syntax (simple variables)
    expanded = expanded.replace(REGEX.SIMPLE_VARIABLE, (match, varName) => {
      // Don't expand if it's part of a longer word (unless it's the whole match)
      const value = this.context.localVars.get(varName) ?? this.context.env[varName];
      return value ?? '';
    });

    // Expand ~ to home directory
    expanded = expanded.replace(/^~/, os.homedir());

    // Expand tilde in paths
    expanded = expanded.replace(/~\//g, `${os.homedir()}/`);

    return expanded;
  }

  /**
   * Evaluate a condition expression
   */
  private evaluateCondition(condition: string): boolean {
    // Trim and remove quotes
    condition = condition.trim();
    
    // Handle string comparisons
    if (condition.includes(' == ')) {
      const [left, right] = condition.split(' == ').map(s => s.trim().replace(/^["']|["']$/g, ''));
      return this.expandVariables(left) === this.expandVariables(right);
    }
    
    if (condition.includes(' != ')) {
      const [left, right] = condition.split(' != ').map(s => s.trim().replace(/^["']|["']$/g, ''));
      return this.expandVariables(left) !== this.expandVariables(right);
    }

    // Handle file tests
    if (condition.startsWith('-f ') || condition.startsWith('-e ')) {
      const file = condition.substring(3).trim();
      const expandedPath = this.expandVariables(file);
      const resolvedPath = path.resolve(this.context.cwd, expandedPath);
      return FileUtils.exists(resolvedPath);
    }

    if (condition.startsWith('-d ')) {
      const dir = condition.substring(3).trim();
      const expandedPath = this.expandVariables(dir);
      const resolvedPath = path.resolve(this.context.cwd, expandedPath);
      return FileUtils.isDirectory(resolvedPath);
    }

    // Default: check if variable is set and non-empty
    const varName = condition.trim();
    const value = this.context.localVars.get(varName) ?? this.context.env[varName];
    return value !== undefined && value !== '';
  }

  /**
   * Check if we're inside an inactive conditional block
   */
  private isInInactiveConditional(): boolean {
    return this.conditionals.length > 0 && !this.conditionals[this.conditionals.length - 1]?.active;
  }

  /**
   * Parse inline environment definitions (for source/dotenv_load)
   */
  private parseInlineEnv(content: string, sourceFile: string): EnvVariable[] {
    const variables: EnvVariable[] = [];
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      const lineNumber = i + 1;

      // Skip empty lines and comments
      if (!line || line.startsWith('#')) {
        continue;
      }

      // Parse variable assignment
      const match = line.match(REGEX.VARIABLE);
      if (match) {
        const varName = match[1] ?? '';
        let varValue = match[2] ?? '';
        
        // Remove surrounding quotes
        varValue = varValue.replace(/^["']|["']$/g, '');
        
        const expandedValue = this.expandVariables(varValue);
        variables.push({
          key: varName,
          value: expandedValue,
          exported: false,
          source: sourceFile,
          lineNumber,
        });
        this.context.localVars.set(varName, expandedValue);
      }
    }

    return variables;
  }

  /**
   * Check if a command exists in PATH
   */
  private commandExists(cmd: string): boolean {
    const pathEnv = (this.context.env['PATH'] || '').split(':');
    const extensions = process.platform === 'win32' ? ['.exe', '.bat', '.cmd', '.ps1'] : [''];

    for (const dir of pathEnv) {
      for (const ext of extensions) {
        const fullPath = path.join(dir, cmd + ext);
        if (FileUtils.exists(fullPath)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Check if a version satisfies a semver requirement
   */
  private satisfiesSemver(version: string, requirement: string): boolean {
    const vParts = version.split('.').map(Number);
    const rParts = requirement.split('.').map(Number);

    for (let i = 0; i < 3; i++) {
      const v = vParts[i] || 0;
      const r = rParts[i] || 0;
      if (v !== r) {
        return false;
      }
    }
    return true;
  }

  /**
   * Get the expansion context
   */
  public getContext(): ExpansionContext {
    return this.context;
  }

  /**
   * Set a variable in the context
   */
  public setVariable(key: string, value: string): void {
    this.context.localVars.set(key, value);
  }

  /**
   * Get warnings from the last parse
   */
  public getWarnings(): string[] {
    return [...this.warnings];
  }

  /**
   * Get errors from the last parse
   */
  public getErrors(): string[] {
    return [...this.errors];
  }
}
