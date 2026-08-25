/**
 * AllowDenyRegistry - Manages the allow/deny status of directories
 * Stores registry in ~/.config/envdir/allow or similar location
 */

import * as path from 'path';
import * as fs from 'fs';
import { RegistryEntry, AllowDenyStatus } from '../types';
import { FileUtils, logger } from '../utils';

/**
 * Registry storage format
 */
interface RegistryData {
  version: number;
  entries: Record<string, RegistryEntry>;
  lastUpdated: string;
}

/**
 * AllowDenyRegistry class
 */
export class AllowDenyRegistry {
  private registryPath: string;
  private data: RegistryData;
  private dirty: boolean = false;

  /**
   * Create a new AllowDenyRegistry
   */
  constructor(configDir?: string) {
    // Determine config directory
    const config = configDir || FileUtils.getConfigDir('envdir');
    
    // Ensure config directory exists
    FileUtils.ensureDirectory(config);
    
    this.registryPath = path.join(config, 'allow');
    this.data = this.loadRegistry();
  }

  /**
   * Load the registry from disk
   */
  private loadRegistry(): RegistryData {
    try {
      if (FileUtils.exists(this.registryPath)) {
        const content = FileUtils.readFile(this.registryPath);
        const data = JSON.parse(content) as RegistryData;
        
        // Validate and migrate data if needed
        this.migrateData(data);
        
        return data;
      }
    } catch (error) {
      logger.error('Error loading registry, creating new one', error instanceof Error ? error : undefined);
    }

    // Return default empty registry
    return {
      version: 1,
      entries: {},
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Migrate registry data if needed
   */
  private migrateData(data: RegistryData): void {
    // Ensure version field exists
    if (data.version === undefined) {
      data.version = 1;
    }

    // Ensure entries exist
    if (!data.entries) {
      data.entries = {};
    }

    // Ensure lastUpdated exists
    if (!data.lastUpdated) {
      data.lastUpdated = new Date().toISOString();
    }
  }

  /**
   * Save the registry to disk
   */
  public save(): void {
    if (!this.dirty) {
      return;
    }

    try {
      this.data.lastUpdated = new Date().toISOString();
      const content = JSON.stringify(this.data, null, 2);
      fs.writeFileSync(this.registryPath, content, 'utf-8');
      this.dirty = false;
      logger.debug(`Registry saved to: ${this.registryPath}`);
    } catch (error) {
      logger.error('Error saving registry', error instanceof Error ? error : undefined);
      throw error;
    }
  }

  /**
   * Mark the registry as dirty (needs saving)
   */
  private markDirty(): void {
    this.dirty = true;
  }

  /**
   * Normalize a directory path for use as a key
   */
  private normalizePath(dirPath: string): string {
    return FileUtils.normalizePath(dirPath);
  }

  /**
   * Get the status of a directory
   */
  public async getStatus(dirPath: string): Promise<AllowDenyStatus> {
    const normalizedPath = this.normalizePath(dirPath);
    const entry = this.data.entries[normalizedPath];

    if (!entry) {
      return 'not_found';
    }

    return entry.status;
  }

  /**
   * Get a registry entry
   */
  public async getEntry(dirPath: string): Promise<RegistryEntry | null> {
    const normalizedPath = this.normalizePath(dirPath);
    return this.data.entries[normalizedPath] || null;
  }

  /**
   * Set the status of a directory
   */
  public async setStatus(
    dirPath: string,
    status: AllowDenyStatus,
    contentHash?: string,
    authorizedBy?: string
  ): Promise<void> {
    const normalizedPath = this.normalizePath(dirPath);
    const existingEntry = this.data.entries[normalizedPath];
    const now = new Date();

    const entry: RegistryEntry = {
      path: normalizedPath,
      status,
      contentHash: contentHash || existingEntry?.contentHash || '',
      createdAt: existingEntry?.createdAt || now,
      updatedAt: now,
      authorizedBy: authorizedBy || existingEntry?.authorizedBy,
    };

    this.data.entries[normalizedPath] = entry;
    this.markDirty();
    this.save();

    logger.debug(`Set status for ${normalizedPath}: ${status}`);
  }

  /**
   * Allow a directory (mark as allowed)
   */
  public async allow(dirPath: string, contentHash?: string, authorizedBy?: string): Promise<void> {
    await this.setStatus(dirPath, 'allowed', contentHash, authorizedBy);
    logger.info(`Allowed: ${dirPath}`);
  }

  /**
   * Deny a directory (mark as denied)
   */
  public async deny(dirPath: string, authorizedBy?: string): Promise<void> {
    const normalizedPath = this.normalizePath(dirPath);
    const existingEntry = await this.getEntry(normalizedPath);
    
    await this.setStatus(
      normalizedPath,
      'denied',
      existingEntry?.contentHash,
      authorizedBy
    );
    
    logger.info(`Denied: ${dirPath}`);
  }

  /**
   * Reset a directory to pending status
   */
  public async reset(dirPath: string): Promise<void> {
    await this.setStatus(dirPath, 'pending');
    logger.info(`Reset to pending: ${dirPath}`);
  }

  /**
   * Remove a directory from the registry
   */
  public async remove(dirPath: string): Promise<boolean> {
    const normalizedPath = this.normalizePath(dirPath);
    
    if (this.data.entries[normalizedPath]) {
      delete this.data.entries[normalizedPath];
      this.markDirty();
      this.save();
      logger.info(`Removed from registry: ${dirPath}`);
      return true;
    }

    return false;
  }

  /**
   * Get all entries with a specific status
   */
  public async getEntriesByStatus(status: AllowDenyStatus): Promise<RegistryEntry[]> {
    return Object.values(this.data.entries).filter(entry => entry.status === status);
  }

  /**
   * Get all entries
   */
  public async getAllEntries(): Promise<RegistryEntry[]> {
    return Object.values(this.data.entries);
  }

  /**
   * Get all allowed directories
   */
  public async getAllowedDirectories(): Promise<string[]> {
    const entries = await this.getEntriesByStatus('allowed');
    return entries.map(entry => entry.path);
  }

  /**
   * Get all denied directories
   */
  public async getDeniedDirectories(): Promise<string[]> {
    const entries = await this.getEntriesByStatus('denied');
    return entries.map(entry => entry.path);
  }

  /**
   * Get all pending directories
   */
  public async getPendingDirectories(): Promise<string[]> {
    const entries = await this.getEntriesByStatus('pending');
    return entries.map(entry => entry.path);
  }

  /**
   * Clear the entire registry
   */
  public async clear(): Promise<void> {
    this.data.entries = {};
    this.markDirty();
    this.save();
    logger.info('Registry cleared');
  }

  /**
   * Clear only denied entries
   */
  public async clearDenied(): Promise<number> {
    const deniedEntries = await this.getEntriesByStatus('denied');
    
    for (const entry of deniedEntries) {
      delete this.data.entries[entry.path];
    }

    if (deniedEntries.length > 0) {
      this.markDirty();
      this.save();
    }

    logger.info(`Cleared ${deniedEntries.length} denied entries`);
    return deniedEntries.length;
  }

  /**
   * Verify that the content hash matches the stored hash
   */
  public async verifyHash(dirPath: string, currentHash: string): Promise<boolean> {
    const entry = await this.getEntry(dirPath);
    
    if (!entry) {
      return false;
    }

    return entry.contentHash === currentHash;
  }

  /**
   * Update the content hash for a directory
   */
  public async updateHash(dirPath: string, newHash: string): Promise<void> {
    const entry = await this.getEntry(dirPath);
    
    if (entry) {
      entry.contentHash = newHash;
      entry.updatedAt = new Date();
      this.markDirty();
      this.save();
    }
  }

  /**
   * Get statistics about the registry
   */
  public async getStatistics(): Promise<{
    total: number;
    allowed: number;
    denied: number;
    pending: number;
    notFound: number;
    lastUpdated: string;
  }> {
    const entries = Object.values(this.data.entries);
    
    const stats = {
      total: entries.length,
      allowed: entries.filter(e => e.status === 'allowed').length,
      denied: entries.filter(e => e.status === 'denied').length,
      pending: entries.filter(e => e.status === 'pending').length,
      notFound: 0, // Not tracked in registry
      lastUpdated: this.data.lastUpdated,
    };

    return stats;
  }

  /**
   * Export registry to a file
   */
  public async exportTo(filePath: string): Promise<void> {
    const exportData = {
      exportedAt: new Date().toISOString(),
      registry: this.data,
    };
    
    FileUtils.writeJsonFile(filePath, exportData);
    logger.info(`Registry exported to: ${filePath}`);
  }

  /**
   * Import registry from a file
   */
  public async importFrom(filePath: string, merge: boolean = true): Promise<void> {
    const importData = FileUtils.readJsonFile<{ registry: RegistryData }>(filePath);
    
    if (!importData || !importData.registry) {
      throw new Error('Invalid registry file format');
    }

    if (merge) {
      // Merge entries
      for (const [path, entry] of Object.entries(importData.registry.entries)) {
        this.data.entries[path] = entry;
      }
    } else {
      // Replace all entries
      this.data = importData.registry;
    }

    this.markDirty();
    this.save();
    logger.info(`Registry imported from: ${filePath}`);
  }

  /**
   * Get the registry file path
   */
  public getRegistryPath(): string {
    return this.registryPath;
  }

  /**
   * Check if a directory is in the registry
   */
  public async hasEntry(dirPath: string): Promise<boolean> {
    const normalizedPath = this.normalizePath(dirPath);
    return normalizedPath in this.data.entries;
  }

  /**
   * Get entries that need re-evaluation (hash mismatch)
   */
  public async getEntriesNeedingReview(): Promise<RegistryEntry[]> {
    const entries = await this.getAllEntries();
    
    // For now, return pending entries
    // In the future, we could track file hashes and compare
    return entries.filter(e => e.status === 'pending');
  }
}
