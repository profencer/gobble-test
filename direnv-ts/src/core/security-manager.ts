/**
 * Security manager for handling .envrc file approvals
 */

import { readFile, writeFile, access, mkdir } from 'fs/promises';
import { join } from 'path';
import type { ApprovalState, ApprovalStatus, Config, ApprovalRequest, ApprovalResponse } from '../types.js';
import { computeHash } from '../utils/hash.js';
import { Logger } from '../utils/logger.js';

const CONFIG_FILE = 'config.json';

export class SecurityManager {
  private config: Config;
  private logger: Logger;
  private approvals: Map<string, ApprovalState> = new Map();
  private loaded = false;

  constructor(config: Config, logger: Logger) {
    this.config = config;
    this.logger = logger;
  }

  /**
   * Initialize the security manager and load approvals
   */
  async initialize(): Promise<void> {
    if (this.loaded) return;

    try {
      await this.ensureConfigDir();
      await this.loadApprovals();
      this.loaded = true;
    } catch (error) {
      this.logger.warn('Failed to initialize security manager, starting fresh', {
        error: error instanceof Error ? error.message : String(error),
      });
      this.loaded = true;
    }
  }

  /**
   * Ensure config directory exists
   */
  private async ensureConfigDir(): Promise<void> {
    try {
      await mkdir(this.config.configDir, { recursive: true });
    } catch {
      // Directory may already exist
    }
  }

  /**
   * Load approvals from disk
   */
  private async loadApprovals(): Promise<void> {
    const approvalPath = join(this.config.configDir, this.config.approvalStore);

    try {
      await access(approvalPath);
      const content = await readFile(approvalPath, 'utf-8');
      const data = JSON.parse(content) as ApprovalState[];

      this.approvals.clear();
      for (const approval of data) {
        this.approvals.set(approval.path, approval);
      }

      this.logger.debug('Loaded approvals', { count: this.approvals.size });
    } catch {
      // File doesn't exist yet, that's ok
      this.logger.debug('No existing approval store found');
    }
  }

  /**
   * Save approvals to disk
   */
  private async saveApprovals(): Promise<void> {
    const approvalPath = join(this.config.configDir, this.config.approvalStore);
    const data = Array.from(this.approvals.values());

    await writeFile(approvalPath, JSON.stringify(data, null, 2), 'utf-8');
    this.logger.debug('Saved approvals', { count: this.approvals.size });
  }

  /**
   * Get approval state for a file
   */
  getApprovalState(path: string): ApprovalStatus {
    const approval = this.approvals.get(path);
    return approval?.status ?? 'pending';
  }

  /**
   * Check if a file is approved
   */
  isApproved(path: string): boolean {
    return this.getApprovalState(path) === 'approved';
  }

  /**
   * Approve a file
   */
  async approve(path: string, content: string): Promise<void> {
    const hash = computeHash(content);

    const existingApproval = this.approvals.get(path);
    const approval: ApprovalState = {
      hash,
      status: 'approved',
      path,
      approvedAt: Date.now(),
      approvedBy: process.env.USER ?? process.env.USERNAME,
    };

    this.approvals.set(path, approval);
    await this.saveApprovals();

    this.logger.info('Approved file', {
      path,
      hash: hash.substring(0, 8),
      previousStatus: existingApproval?.status ?? 'pending',
    });
  }

  /**
   * Block a file
   */
  async block(path: string): Promise<void> {
    const approval: ApprovalState = {
      hash: this.approvals.get(path)?.hash ?? '',
      status: 'blocked',
      path,
      approvedAt: Date.now(),
    };

    this.approvals.set(path, approval);
    await this.saveApprovals();

    this.logger.info('Blocked file', { path });
  }

  /**
   * Revoke approval (mark as pending)
   */
  async revoke(path: string): Promise<void> {
    const existing = this.approvals.get(path);
    if (existing) {
      const approval: ApprovalState = {
        ...existing,
        status: 'pending',
      };
      this.approvals.set(path, approval);
      await this.saveApprovals();
      this.logger.info('Revoked approval', { path });
    }
  }

  /**
   * Revoke all approvals
   */
  async revokeAll(): Promise<void> {
    for (const [path, approval] of this.approvals) {
      if (approval.status === 'approved') {
        this.approvals.set(path, { ...approval, status: 'pending' });
      }
    }
    await this.saveApprovals();
    this.logger.info('Revoked all approvals');
  }

  /**
   * Check if file content matches approved hash
   */
  verifyFile(path: string, content: string): boolean {
    const approval = this.approvals.get(path);
    if (!approval) return false;

    const hash = computeHash(content);
    return approval.hash === hash;
  }

  /**
   * Request approval for a file
   */
  async requestApproval(request: ApprovalRequest): Promise<ApprovalResponse> {
    const existingApproval = this.approvals.get(request.path);

    // Check if file has been modified since approval
    if (existingApproval && existingApproval.status === 'approved') {
      if (!this.verifyFile(request.path, request.content)) {
        // File has been modified, require re-approval
        await this.revoke(request.path);
        return {
          path: request.path,
          approved: false,
          reason: 'File has been modified since last approval',
        };
      }
      return { path: request.path, approved: true };
    }

    // Not yet approved
    return {
      path: request.path,
      approved: false,
      reason: request.isNew
        ? 'File is not yet approved'
        : 'File is not approved or has been modified',
    };
  }

  /**
   * Get all approvals
   */
  getAllApprovals(): ApprovalState[] {
    return Array.from(this.approvals.values());
  }

  /**
   * Get approvals by status
   */
  getApprovalsByStatus(status: ApprovalStatus): ApprovalState[] {
    return this.getAllApprovals().filter(a => a.status === status);
  }

  /**
   * Clean up stale approvals (files that no longer exist)
   */
  async cleanupStaleApprovals(): Promise<number> {
    let removed = 0;

    for (const [path] of this.approvals) {
      try {
        await access(path);
      } catch {
        // File no longer exists, remove approval
        this.approvals.delete(path);
        removed++;
      }
    }

    if (removed > 0) {
      await this.saveApprovals();
      this.logger.info('Cleaned up stale approvals', { removed });
    }

    return removed;
  }
}

/**
 * Create a new security manager instance
 */
export function createSecurityManager(config: Config, logger: Logger): SecurityManager {
  return new SecurityManager(config, logger);
}
