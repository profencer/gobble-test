/**
 * Environment file parser for .envrc and .env files
 */

import type { EnvVariable, ParseResult, ParseError, ParseWarning } from '../types.js';
import { computeHash } from '../utils/hash.js';

export class EnvFileParser {
  /**
   * Parse content and extract environment variables
   */
  parse(content: string, filePath: string): ParseResult {
    const lines = content.split(/\r?\n/);
    const variables: EnvVariable[] = [];
    const errors: ParseError[] = [];
    const warnings: ParseWarning[] = [];

    let seenKeys = new Set<string>();

    for (let i = 0; i < lines.length; i++) {
      const lineNum = i + 1;
      const line = lines[i] ?? '';
      const trimmedLine = line.trim();

      // Skip empty lines and comments
      if (trimmedLine === '' || trimmedLine.startsWith('#')) {
        continue;
      }

      // Try to parse as KEY=VALUE
      const parsed = this.parseLine(trimmedLine, lineNum, filePath);

      if (parsed.error) {
        errors.push(parsed.error);
        continue;
      }

      if (parsed.variable) {
        // Check for duplicate keys
        if (seenKeys.has(parsed.variable.key)) {
          warnings.push({
            line: lineNum,
            message: `Duplicate key '${parsed.variable.key}', previous value will be overwritten`,
            content: trimmedLine,
          });
        }
        seenKeys.add(parsed.variable.key);
        variables.push(parsed.variable);
      }
    }

    return {
      success: errors.length === 0,
      variables,
      errors,
      warnings,
    };
  }

  /**
   * Parse a single line of environment variable assignment
   */
  private parseLine(
    line: string,
    lineNum: number,
    source: string
  ): { variable?: EnvVariable; error?: ParseError } {
    // Remove 'export ' prefix if present
    let content = line;
    if (content.startsWith('export ')) {
      content = content.substring(7).trim();
    }

    // Match KEY=VALUE or KEY="VALUE" or KEY='VALUE'
    const match = content.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s);

    if (!match) {
      return {
        error: {
          line: lineNum,
          message: `Invalid syntax: expected KEY=VALUE format`,
          content: line,
        },
      };
    }

    const key = match[1] ?? '';
    let value = match[2] ?? '';

    // Remove quotes if present
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    return {
      variable: {
        key,
        value,
        source,
        line: lineNum,
      },
    };
  }

  /**
   * Expand variables within a value string
   */
  expandVariables(
    value: string,
    variables: Map<string, string>,
    visited: Set<string> = new Set()
  ): string {
    // Handle ${VAR:-default} syntax
    value = value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*):-([^}]*)\}/g, (_, varName, defaultValue) => {
      return variables.get(varName) ?? defaultValue;
    });

    // Handle ${VAR} syntax
    value = value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, varName) => {
      if (visited.has(varName)) {
        throw new Error(`Circular reference detected for variable: ${varName}`);
      }
      visited.add(varName);
      return variables.get(varName) ?? '';
    });

    // Handle $VAR syntax
    value = value.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (_, varName) => {
      if (visited.has(varName)) {
        throw new Error(`Circular reference detected for variable: ${varName}`);
      }
      visited.add(varName);
      return variables.get(varName) ?? '';
    });

    return value;
  }

  /**
   * Process variables with expansion
   */
  processVariables(variables: EnvVariable[]): EnvVariable[] {
    // Build a map for expansion
    const varMap = new Map<string, string>();
    const result: EnvVariable[] = [];

    for (const variable of variables) {
      try {
        const expandedValue = this.expandVariables(variable.value, varMap);
        varMap.set(variable.key, expandedValue);
        result.push({
          ...variable,
          value: expandedValue,
        });
      } catch (error) {
        // If expansion fails, keep original value but log warning
        result.push(variable);
      }
    }

    return result;
  }

  /**
   * Compute hash of file content
   */
  computeFileHash(content: string): string {
    return computeHash(content);
  }

  /**
   * Validate a .envrc or .env file content
   */
  validate(content: string): ParseResult {
    return this.parse(content, '<validation>');
  }

  /**
   * Check if a line is a comment
   */
  isComment(line: string): boolean {
    const trimmed = line.trim();
    return trimmed === '' || trimmed.startsWith('#');
  }

  /**
   * Strip comments from content
   */
  stripComments(content: string): string {
    const lines = content.split(/\r?\n/);
    return lines
      .map(line => {
        const trimmed = line.trim();
        // Handle inline comments (only for unquoted values)
        const hashIndex = line.indexOf('#');
        if (hashIndex >= 0) {
          // Check if # is inside quotes
          const beforeHash = line.substring(0, hashIndex);
          const singleQuotes = (beforeHash.match(/'/g) ?? []).length;
          const doubleQuotes = (beforeHash.match(/"/g) ?? []).length;
          if (singleQuotes % 2 === 0 && doubleQuotes % 2 === 0) {
            return beforeHash.trimEnd();
          }
        }
        return line;
      })
      .join('\n');
  }
}

/**
 * Create a new parser instance
 */
export function createParser(): EnvFileParser {
  return new EnvFileParser();
}
