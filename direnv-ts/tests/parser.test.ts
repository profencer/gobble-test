/**
 * Tests for EnvFileParser
 */

import { describe, it, expect } from 'vitest';
import { EnvFileParser } from '../src/core/env-file-parser.js';

describe('EnvFileParser', () => {
  const parser = new EnvFileParser();

  describe('parse', () => {
    it('should parse simple KEY=VALUE pairs', () => {
      const result = parser.parse('FOO=bar', '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables).toHaveLength(1);
      expect(result.variables[0]?.key).toBe('FOO');
      expect(result.variables[0]?.value).toBe('bar');
      expect(result.variables[0]?.source).toBe('/test/.envrc');
    });

    it('should parse KEY="VALUE" with double quotes', () => {
      const result = parser.parse('FOO="hello world"', '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.value).toBe('hello world');
    });

    it('should parse KEY=\'VALUE\' with single quotes', () => {
      const result = parser.parse("FOO='hello world'", '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.value).toBe('hello world');
    });

    it('should parse export KEY=VALUE', () => {
      const result = parser.parse('export FOO=bar', '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.key).toBe('FOO');
    });

    it('should handle comments', () => {
      const content = `
# This is a comment
FOO=bar
# Another comment
BAZ=qux
`;
      const result = parser.parse(content, '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables).toHaveLength(2);
      expect(result.variables[0]?.key).toBe('FOO');
      expect(result.variables[1]?.key).toBe('BAZ');
    });

    it('should skip empty lines', () => {
      const content = `
FOO=bar

BAZ=qux

`;
      const result = parser.parse(content, '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables).toHaveLength(2);
    });

    it('should handle multiline values', () => {
      const content = 'FOO="line1\\nline2"', '/test/.envrc';
      const result = parser.parse(content, '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.value).toBe('line1\\nline2');
    });

    it('should handle empty values', () => {
      const result = parser.parse('FOO=', '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.value).toBe('');
    });

    it('should handle variables with numbers in keys', () => {
      const result = parser.parse('FOO123=bar', '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.key).toBe('FOO123');
    });

    it('should handle underscores in keys', () => {
      const result = parser.parse('FOO_BAR_123=baz', '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.key).toBe('FOO_BAR_123');
    });

    it('should return error for invalid syntax', () => {
      const result = parser.parse('invalid line', '/test/.envrc');

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]?.message).toContain('Invalid syntax');
    });

    it('should report error for key starting with number', () => {
      const result = parser.parse('123FOO=bar', '/test/.envrc');

      expect(result.success).toBe(false);
      expect(result.errors[0]?.line).toBe(1);
    });

    it('should handle values with equals signs', () => {
      const result = parser.parse('FOO=bar=baz', '/test/.envrc');

      expect(result.success).toBe(true);
      expect(result.variables[0]?.value).toBe('bar=baz');
    });
  });

  describe('expandVariables', () => {
    it('should expand simple $VAR references', () => {
      const vars = new Map([['FOO', 'bar']]);
      const result = parser.expandVariables('$FOO', vars);

      expect(result).toBe('bar');
    });

    it('should expand ${VAR} references', () => {
      const vars = new Map([['FOO', 'bar']]);
      const result = parser.expandVariables('${FOO}', vars);

      expect(result).toBe('bar');
    });

    it('should expand ${VAR:-default} with default', () => {
      const vars = new Map([['FOO', 'bar']]);
      const result = parser.expandVariables('${MISSING:-default}', vars);

      expect(result).toBe('default');
    });

    it('should use value when ${VAR:-default} has value', () => {
      const vars = new Map([['FOO', 'bar']]);
      const result = parser.expandVariables('${FOO:-default}', vars);

      expect(result).toBe('bar');
    });

    it('should detect circular references', () => {
      const vars = new Map<string, string>([
        ['A', '$B'],
        ['B', '$A'],
      ]);

      expect(() => parser.expandVariables('$A', vars)).toThrow('Circular reference');
    });

    it('should handle mixed expansions', () => {
      const vars = new Map<string, string>([
        ['FOO', 'hello'],
        ['BAR', 'world'],
      ]);
      const result = parser.expandVariables('$FOO $BAR', vars);

      expect(result).toBe('hello world');
    });

    it('should handle empty variable values', () => {
      const vars = new Map([['EMPTY', '']]);
      const result = parser.expandVariables('$EMPTY', vars);

      expect(result).toBe('');
    });

    it('should keep unresolved variables as-is', () => {
      const vars = new Map<string, string>();
      const result = parser.expandVariables('$UNDEFINED', vars);

      expect(result).toBe('');
    });
  });

  describe('processVariables', () => {
    it('should process variables in order', () => {
      const variables = [
        { key: 'A', value: 'value-a', source: '/test' },
        { key: 'B', value: '$A', source: '/test' },
        { key: 'C', value: '$B', source: '/test' },
      ];

      const result = parser.processVariables(variables);

      expect(result[0]?.value).toBe('value-a');
      expect(result[1]?.value).toBe('value-a');
      expect(result[2]?.value).toBe('value-a');
    });
  });

  describe('computeFileHash', () => {
    it('should compute consistent hash', () => {
      const content = 'FOO=bar';
      const hash1 = parser.computeFileHash(content);
      const hash2 = parser.computeFileHash(content);

      expect(hash1).toBe(hash2);
    });

    it('should compute different hashes for different content', () => {
      const hash1 = parser.computeFileHash('FOO=bar');
      const hash2 = parser.computeFileHash('FOO=baz');

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('isComment', () => {
    it('should identify comments', () => {
      expect(parser.isComment('# comment')).toBe(true);
      expect(parser.isComment('  # indented comment')).toBe(true);
      expect(parser.isComment('')).toBe(true);
    });

    it('should identify non-comments', () => {
      expect(parser.isComment('FOO=bar')).toBe(false);
      expect(parser.isComment('export FOO=bar')).toBe(false);
    });
  });

  describe('stripComments', () => {
    it('should remove full-line comments', () => {
      const content = '# comment\nFOO=bar';
      const result = parser.stripComments(content);

      expect(result).toBe('\nFOO=bar');
    });
  });
});
