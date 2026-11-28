import crypto from 'node:crypto';
import { config } from '../config/env.js';

/**
 * Verifies a Shopify webhook HMAC-SHA256 signature against the raw request body.
 * Uses constant-time comparison to prevent timing attacks.
 */
export function verifyShopifyHmac(rawBodyBuffer, hmacHeader, secret = config.shopify.webhookSecret) {
  if (!rawBodyBuffer || !hmacHeader || !secret) {
    return false;
  }

  const expectedDigest = crypto
    .createHmac('sha256', secret)
    .update(rawBodyBuffer)
    .digest('base64');

  const expectedBuf = Buffer.from(expectedDigest, 'utf8');
  const receivedBuf = Buffer.from(String(hmacHeader).trim(), 'utf8');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Computes a Shopify-compatible base64 HMAC-SHA256 signature for testing/simulation.
 */
export function signShopifyHmac(payloadStringOrBuffer, secret = config.shopify.webhookSecret) {
  return crypto
    .createHmac('sha256', secret)
    .update(payloadStringOrBuffer)
    .digest('base64');
}

function getCipherKey() {
  return crypto.createHash('sha256').update(config.tokenEncryptionKey).digest();
}

/**
 * Encrypts a store token reference at rest using AES-256-GCM.
 */
export function encryptToken(plainToken) {
  if (!plainToken) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainToken, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a stored AES-256-GCM token reference. Returns null if missing or malformed.
 */
export function decryptToken(encryptedPayload) {
  if (!encryptedPayload || typeof encryptedPayload !== 'string') return null;
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) return null;
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getCipherKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Returns a safe masked representation of a token for API responses & UI display.
 */
export function maskToken(token) {
  if (!token) return 'not_configured';
  if (token.length <= 10) return '****';
  return `${token.slice(0, 6)}...${token.slice(-4)}`;
}
