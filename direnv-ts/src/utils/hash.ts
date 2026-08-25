/**
 * Hash utilities for file integrity verification
 */

import { createHash } from 'crypto';

/**
 * Compute SHA-256 hash of content
 */
export function computeHash(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Compute hash of file contents
 */
export async function computeFileHash(filePath: string): Promise<string> {
  const content = await Bun.file(filePath).text();
  return computeHash(content);
}

/**
 * Verify content matches expected hash
 */
export function verifyHash(content: string, expectedHash: string): boolean {
  const actualHash = computeHash(content);
  return timingSafeEqual(actualHash, expectedHash);
}

/**
 * Timing-safe string comparison to prevent timing attacks
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Generate a short hash (first 8 characters)
 */
export function shortHash(content: string): string {
  return computeHash(content).substring(0, 8);
}
