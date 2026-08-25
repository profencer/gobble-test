/**
 * ConfigManager - Manages application configuration
 * Handles loading, saving, and merging configurations from multiple sources
 */

import * as path from 'path';
import { EnvdirConfig, FeatureFlags } from '../types';
import { FileUtils, logger } from '../utils';

/**
 * Configuration sources (in order of precedence)
 */
export enum ConfigSource {
  /** Default configuration */
  DEFAULT = 'default',
  /** Environment variables */
  ENVIRONMENT = 'environment',
  /** Global config file (~/.config/envdir/config.yaml) */
  GLOBAL = 'global',
  /** Project config file (.envdir in current directory) */
  PROJECT = 'project',
  /** Command line arguments */
  CLI = 'cli',
}

/**
 * Configuration file data
 */
interface ConfigFile {
  version: number;
  config: Partial<EnvdirConfig>;
}

/**
 * Default configuration
 */
const DEFAULT_CONFIG: EnvdirConfig = {
  configDir: FileUtils.getConfigDir('envdir'),
  debug: false,
  verbose: false,
  whitelistCommands: [],
  blacklistCommands: [],
  rcFileName: '.envrc',
  logFile: undefined,
  features: {
    watchMode: true,
    autoAllow: false,
    pathCaching: true,
    securityWarnings: true,
  },
  shellType: 'bash',
};

/**
 * Environment variable mappings
 */
const ENV_MAPPINGS: Record<string, keyof EnvdirConfig> = {
  ENVDIR_CONFIG_DIR: 'configDir',
  ENVDIR_DEBUG: 'debug',
  ENVDIR_VERBOSE: 'verbose',
  ENVDIR_RC_FILE: 'rcFileName',
  ENVDIR_LOG_FILE: 'logFile',
  ENVDIR_SHELL: 'shellType',
};

/**
 * ConfigManager class
 */
export class ConfigManager {
  private config: EnvdirConfig;
  private sources: Map<keyof EnvdirConfig, ConfigSource> = new Map();
  private configDir: string;

  /**
   * Create a new ConfigManager
   */
  constructor(configDir?: string) {
    this.configDir = configDir || FileUtils.getConfigDir('envdir');
    this.config = { ...DEFAULT_CONFIG };
    
    // Load configuration from all sources
    this.load();
  }

  /**
   * Load configuration from all sources
   */
  public load(): void {
    // Start with defaults
    this.config = { ...DEFAULT_CONFIG };
    this.sources.clear();

    // Set default source for all default values
    for (const key of Object.keys(DEFAULT_CONFIG) as (keyof EnvdirConfig)[]) {
      this.sources.set(key, ConfigSource.DEFAULT);
    }

    // Load from global config
    this.loadGlobalConfig();

    // Load from project config
    this.loadProjectConfig();

    // Load from environment
    this.loadFromEnvironment();

    // Ensure config directory exists
    FileUtils.ensureDirectory(this.config.configDir);
  }

  /**
   * Load configuration from global config file
   */
  private loadGlobalConfig(): void {
    const globalConfigPath = path.join(this.configDir, 'config.yaml');
    
    try {
      if (FileUtils.exists(globalConfigPath)) {
        const content = FileUtils.readFile(globalConfigPath);
        const parsed = this.parseYaml(content) as Partial<ConfigFile>;
        
        if (parsed?.config) {
          this.mergeConfig(parsed.config, ConfigSource.GLOBAL);
        }
      }
    } catch (error) {
      logger.warn(`Failed to load global config: ${globalConfigPath}`, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Load configuration from project config file
   */
  private loadProjectConfig(): void {
    const projectConfigPath = path.join(process.cwd(), '.envdir');
    
    try {
      if (FileUtils.exists(projectConfigPath)) {
        const content = FileUtils.readFile(projectConfigPath);
        const parsed = this.parseYaml(content) as Partial<EnvdirConfig>;
        
        if (parsed) {
          this.mergeConfig(parsed, ConfigSource.PROJECT);
        }
      }
    } catch (error) {
      logger.warn(`Failed to load project config: ${projectConfigPath}`, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Load configuration from environment variables
   */
  private loadFromEnvironment(): void {
    for (const [envVar, configKey] of Object.entries(ENV_MAPPINGS)) {
      const value = process.env[envVar];
      
      if (value !== undefined) {
        let parsedValue: unknown = value;
        
        // Parse boolean values
        if (configKey === 'debug' || configKey === 'verbose') {
          parsedValue = value === 'true' || value === '1';
        }
        
        // Parse feature flags
        if (configKey === 'features' && typeof value === 'string') {
          try {
            parsedValue = JSON.parse(value);
          } catch {
            // Ignore parse errors
          }
        }
        
        this.setValue(configKey as keyof EnvdirConfig, parsedValue, ConfigSource.ENVIRONMENT);
      }
    }

    // Check for feature flags
    const features: Partial<FeatureFlags> = {};
    
    if (process.env['ENVDIR_WATCH_MODE'] !== undefined) {
      features.watchMode = process.env['ENVDIR_WATCH_MODE'] === 'true';
    }
    if (process.env['ENVDIR_AUTO_ALLOW'] !== undefined) {
      features.autoAllow = process.env['ENVDIR_AUTO_ALLOW'] === 'true';
    }
    if (process.env['ENVDIR_PATH_CACHING'] !== undefined) {
      features.pathCaching = process.env['ENVDIR_PATH_CACHING'] === 'true';
    }
    if (process.env['ENVDIR_SECURITY_WARNINGS'] !== undefined) {
      features.securityWarnings = process.env['ENVDIR_SECURITY_WARNINGS'] === 'true';
    }

    if (Object.keys(features).length > 0) {
      this.setValue('features', { ...this.config.features, ...features }, ConfigSource.ENVIRONMENT);
    }
  }

  /**
   * Merge configuration into the current config
   */
  private mergeConfig(newConfig: Partial<EnvdirConfig>, source: ConfigSource): void {
    for (const [key, value] of Object.entries(newConfig)) {
      if (value !== undefined) {
        this.setValue(key as keyof EnvdirConfig, value, source);
      }
    }
  }

  /**
   * Set a configuration value
   */
  private setValue(key: keyof EnvdirConfig, value: unknown, source: ConfigSource): void {
    // Only override if the new source has higher precedence
    const currentSource = this.sources.get(key);
    
    if (this.getSourcePriority(source) >= this.getSourcePriority(currentSource || ConfigSource.DEFAULT)) {
      (this.config as unknown as Record<string, unknown>)[key] = value;
      this.sources.set(key, source);
    }
  }

  /**
   * Get priority of a configuration source (higher = more precedence)
   */
  private getSourcePriority(source: ConfigSource): number {
    const priorities: Record<ConfigSource, number> = {
      [ConfigSource.DEFAULT]: 0,
      [ConfigSource.GLOBAL]: 1,
      [ConfigSource.PROJECT]: 2,
      [ConfigSource.ENVIRONMENT]: 3,
      [ConfigSource.CLI]: 4,
    };
    return priorities[source];
  }

  /**
   * Get a configuration value
   */
  public get<K extends keyof EnvdirConfig>(key: K): EnvdirConfig[K] {
    return this.config[key];
  }

  /**
   * Get the entire configuration
   */
  public getAll(): EnvdirConfig {
    return { ...this.config };
  }

  /**
   * Set a configuration value
   */
  public set<K extends keyof EnvdirConfig>(key: K, value: EnvdirConfig[K], source: ConfigSource = ConfigSource.CLI): void {
    this.setValue(key, value, source);
  }

  /**
   * Get the source of a configuration value
   */
  public getSource(key: keyof EnvdirConfig): ConfigSource {
    return this.sources.get(key) || ConfigSource.DEFAULT;
  }

  /**
   * Get the configuration directory
   */
  public getConfigDir(): string {
    return this.configDir;
  }

  /**
   * Save configuration to the global config file
   */
  public save(): void {
    const configPath = path.join(this.configDir, 'config.yaml');
    
    const configFile: ConfigFile = {
      version: 1,
      config: this.config,
    };

    try {
      FileUtils.ensureDirectory(this.configDir);
      const content = this.stringifyYaml(configFile);
      FileUtils.writeFile(configPath, content);
      logger.info(`Configuration saved to: ${configPath}`);
    } catch (error) {
      logger.error('Failed to save configuration', error instanceof Error ? error : undefined);
      throw error;
    }
  }

  /**
   * Update configuration from CLI arguments
   */
  public updateFromArgs(args: Record<string, unknown>): void {
    for (const [key, value] of Object.entries(args)) {
      if (value !== undefined) {
        this.set(key as keyof EnvdirConfig, value as EnvdirConfig[keyof EnvdirConfig], ConfigSource.CLI);
      }
    }
  }

  /**
   * Reset configuration to defaults
   */
  public reset(): void {
    this.config = { ...DEFAULT_CONFIG };
    this.sources.clear();
    
    for (const key of Object.keys(DEFAULT_CONFIG) as (keyof EnvdirConfig)[]) {
      this.sources.set(key, ConfigSource.DEFAULT);
    }
  }

  /**
   * Get configuration as JSON
   */
  public toJson(): string {
    return JSON.stringify(this.config, null, 2);
  }

  /**
   * Get configuration summary
   */
  public getSummary(): {
    config: EnvdirConfig;
    sources: Record<string, ConfigSource>;
  } {
    const sources: Record<string, ConfigSource> = {};
    
    for (const [key, source] of this.sources) {
      sources[key] = source;
    }

    return {
      config: this.config,
      sources,
    };
  }

  /**
   * Parse YAML (simple implementation)
   */
  private parseYaml(content: string): unknown {
    try {
      // Try to use the yaml package if available
      // For now, use simple JSON parsing as fallback
      return JSON.parse(content);
    } catch {
      // Simple YAML parsing for basic key-value pairs
      const result: Record<string, unknown> = {};
      const lines = content.split('\n');
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        
        const colonIndex = trimmed.indexOf(':');
        if (colonIndex > 0) {
          const key = trimmed.substring(0, colonIndex).trim();
          let value: unknown = trimmed.substring(colonIndex + 1).trim();
          
          // Remove quotes
          if ((value as string).startsWith('"') && (value as string).endsWith('"')) {
            value = (value as string).slice(1, -1);
          } else if ((value as string).startsWith("'") && (value as string).endsWith("'")) {
            value = (value as string).slice(1, -1);
          }
          
          // Parse booleans
          if (value === 'true') value = true;
          if (value === 'false') value = false;
          
          result[key] = value;
        }
      }
      
      return result;
    }
  }

  /**
   * Convert to YAML (simple implementation)
   */
  private stringifyYaml(obj: unknown): string {
    if (typeof obj === 'object' && obj !== null) {
      const lines: string[] = [];
      
      for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
        if (typeof value === 'object' && value !== null) {
          lines.push(`${key}:`);
          const nested = this.stringifyYaml(value);
          for (const nestedLine of nested.split('\n')) {
            lines.push(`  ${nestedLine}`);
          }
        } else if (typeof value === 'string') {
          lines.push(`${key}: "${value}"`);
        } else {
          lines.push(`${key}: ${value}`);
        }
      }
      
      return lines.join('\n');
    }
    
    return String(obj);
  }
}

// Export a singleton instance
let configManagerInstance: ConfigManager | null = null;

export function getConfigManager(configDir?: string): ConfigManager {
  if (!configManagerInstance) {
    configManagerInstance = new ConfigManager(configDir);
  }
  return configManagerInstance;
}
