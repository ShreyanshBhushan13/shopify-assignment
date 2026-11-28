import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { getDb } from '../db/database.js';
import { encryptToken, maskToken } from '../utils/crypto.js';

function mapStoreRow(row) {
  return {
    id: row.id,
    storeName: row.store_name,
    shopDomain: row.shop_domain,
    installationStatus: row.installation_status,
    tokenPreview: row.token_preview || 'not_configured',
    apiVersion: row.api_version,
    scopes: JSON.parse(row.scopes || '[]'),
    connectedAt: row.connected_at,
  };
}

export function listStores() {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM stores ORDER BY connected_at ASC').all();
  return rows.map(mapStoreRow);
}

export function connectStore({ storeName, shopDomain, accessToken, apiVersion, scopes }) {
  if (!shopDomain || !String(shopDomain).trim()) {
    const err = new Error('"shopDomain" is required (e.g., my-store.myshopify.com).');
    err.statusCode = 400;
    throw err;
  }

  const normalizedDomain = String(shopDomain)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase();

  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(normalizedDomain)) {
    const err = new Error('Invalid shopDomain format. Expected "<store-handle>.myshopify.com".');
    err.statusCode = 400;
    throw err;
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  const id = `store_${crypto.createHash('sha1').update(normalizedDomain).digest('hex').slice(0, 8)}`;
  const cleanName = (storeName && String(storeName).trim()) || normalizedDomain.split('.')[0];
  const tokenStr = accessToken ? String(accessToken).trim() : '';
  const encrypted = tokenStr ? encryptToken(tokenStr) : null;
  const preview = tokenStr ? maskToken(tokenStr) : 'sandbox_demo_token';
  const status = tokenStr ? 'connected' : 'sandbox';
  const scopeList = Array.isArray(scopes)
    ? scopes
    : typeof scopes === 'string'
      ? scopes.split(',').map((s) => s.trim()).filter(Boolean)
      : config.shopify.requiredScopes;

  db.prepare(`
    INSERT INTO stores (id, store_name, shop_domain, installation_status, token_reference, token_preview, api_version, scopes, connected_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(shop_domain) DO UPDATE SET
      store_name = excluded.store_name,
      installation_status = excluded.installation_status,
      token_reference = COALESCE(excluded.token_reference, stores.token_reference),
      token_preview = COALESCE(excluded.token_preview, stores.token_preview),
      api_version = excluded.api_version,
      scopes = excluded.scopes
  `).run(
    id,
    cleanName,
    normalizedDomain,
    status,
    encrypted,
    preview,
    apiVersion || config.shopify.apiVersion,
    JSON.stringify(scopeList),
    nowIso
  );

  const row = db.prepare('SELECT * FROM stores WHERE shop_domain = ?').get(normalizedDomain);
  return mapStoreRow(row);
}
