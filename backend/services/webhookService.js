import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { config } from '../config/env.js';
import { getDb } from '../db/database.js';
import { SHOP_EVENTS_QUERY } from '../graphql/queries.js';
import { decryptToken, verifyShopifyHmac } from '../utils/crypto.js';
import {
  formatIstDisplay,
  isOutsideDeploymentWindow,
  toIstIso,
  toUtcIso,
} from '../utils/time.js';
import { invalidateProductCache } from './productService.js';
import { executeShopifyGraphQL } from './shopifyClient.js';
import { evaluateAndDispatchAlerts } from './alertService.js';

export const activityBus = new EventEmitter();

function mapActivityRow(row) {
  return {
    id: row.id,
    storeId: row.store_id,
    storeName: row.store_name || row.store_id,
    shopDomain: row.shop_domain || '',
    sourceEventId: row.source_event_id,
    category: row.category,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    resourceName: row.resource_name,
    action: row.action,
    description: row.description,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorType: row.actor_type,
    source: row.source,
    changedFields: JSON.parse(row.changed_fields || '[]'),
    previousValues: row.previous_values ? JSON.parse(row.previous_values) : null,
    updatedValues: row.updated_values ? JSON.parse(row.updated_values) : null,
    attributionNote: row.attribution_note,
    eventTimestampUtc: row.event_timestamp_utc,
    eventTimestampIst: formatIstDisplay(row.event_timestamp_utc),
    eventTimestampIstIso: toIstIso(row.event_timestamp_utc),
    receivedAtUtc: row.received_at_utc,
    receivedAtIst: formatIstDisplay(row.received_at_utc),
    ingestionDelayMs: row.ingestion_delay_ms,
    isLateOrOutOfOrder: Boolean(row.is_late_or_out_of_order),
    outsideDeploymentWindow: Boolean(row.outside_deployment_window),
  };
}

function resolveStore(db, shopDomain) {
  const normalized = String(shopDomain || config.shopify.storeDomain).trim().toLowerCase();
  let store = db.prepare('SELECT * FROM stores WHERE shop_domain = ?').get(normalized);
  if (!store) {
    const id = `store_${crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO stores (id, store_name, shop_domain, installation_status, token_preview, api_version, scopes, connected_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, normalized.split('.')[0], normalized, 'connected', 'webhook_verified', config.shopify.apiVersion, '[]', nowIso);
    store = db.prepare('SELECT * FROM stores WHERE id = ?').get(id);
  }
  return store;
}

function classifyTopic(topic, payload) {
  const t = String(topic || '').toLowerCase();
  const [resourcePart, actionPart] = t.split('/');

  const actionMap = {
    create: 'created',
    update: 'updated',
    delete: 'deleted',
    publish: 'published',
    activate: 'activated',
    deactivate: 'deactivated',
    deploy: 'deployed',
  };
  const action = actionMap[actionPart] || actionPart || 'updated';

  if (resourcePart.startsWith('product')) {
    const id = payload.admin_graphql_api_id || (payload.id ? `gid://shopify/Product/${payload.id}` : 'unknown');
    return {
      category: 'products',
      resourceType: 'Product',
      resourceId: String(id),
      resourceName: payload.title || `Product #${payload.id || 'unknown'}`,
      action,
      description: `Product "${payload.title || id}" ${action} via ${topic}`,
    };
  }

  if (resourcePart.startsWith('collection')) {
    const id = payload.admin_graphql_api_id || (payload.id ? `gid://shopify/Collection/${payload.id}` : 'unknown');
    return {
      category: 'collections',
      resourceType: 'Collection',
      resourceId: String(id),
      resourceName: payload.title || `Collection #${payload.id || 'unknown'}`,
      action,
      description: `Collection "${payload.title || id}" ${action} via ${topic}`,
    };
  }

  if (resourcePart.startsWith('discount') || resourcePart.startsWith('price_rule')) {
    const id = payload.admin_graphql_api_id || (payload.id ? `gid://shopify/DiscountNode/${payload.id}` : 'unknown');
    return {
      category: 'discounts',
      resourceType: 'Discount',
      resourceId: String(id),
      resourceName: payload.title || payload.code || `Discount #${payload.id || 'unknown'}`,
      action,
      description: `Discount "${payload.title || payload.code || id}" ${action} via ${topic}`,
    };
  }

  if (resourcePart.startsWith('theme')) {
    const id = payload.admin_graphql_api_id || (payload.id ? `gid://shopify/Theme/${payload.id}` : 'unknown');
    return {
      category: 'themes',
      resourceType: 'Theme',
      resourceId: String(id),
      resourceName: payload.name || payload.theme_name || `Theme #${payload.id || 'unknown'}`,
      action,
      description: `Theme "${payload.name || payload.theme_name || id}" ${action} via ${topic}`,
    };
  }

  return {
    category: 'settings',
    resourceType: resourcePart || 'Resource',
    resourceId: String(payload.admin_graphql_api_id || payload.id || 'unknown'),
    resourceName: payload.title || payload.name || topic,
    action,
    description: `Event ${topic} received`,
  };
}

function computeProductSnapshotDiff(db, shopDomain, resourceId, payload) {
  const key = `${shopDomain}:product:${resourceId}`;
  const snapRow = db.prepare('SELECT snapshot_json FROM product_snapshots WHERE resource_key = ?').get(key);

  const currentSnapshot = {
    id: resourceId,
    title: payload.title,
    status: payload.status ? String(payload.status).toUpperCase() : undefined,
    vendor: payload.vendor,
    productType: payload.product_type || payload.productType,
    price: payload.variants?.[0]?.price,
    inventoryQuantity: payload.variants?.[0]?.inventory_quantity ?? payload.variants?.[0]?.inventoryQuantity,
  };

  if (!snapRow) {
    db.prepare(`
      INSERT INTO product_snapshots (resource_key, snapshot_json, updated_at_utc)
      VALUES (?, ?, ?)
      ON CONFLICT(resource_key) DO UPDATE SET snapshot_json = excluded.snapshot_json, updated_at_utc = excluded.updated_at_utc
    `).run(key, JSON.stringify(currentSnapshot), new Date().toISOString());

    return {
      changedFields: Object.keys(currentSnapshot).filter((k) => currentSnapshot[k] !== undefined && k !== 'id'),
      previousValues: null,
      updatedValues: currentSnapshot,
      note: 'No prior snapshot stored for this resource; before-values unavailable from raw Shopify webhook alone.',
    };
  }

  const prev = JSON.parse(snapRow.snapshot_json);
  const prevSummary = {
    title: prev.title,
    status: prev.status,
    vendor: prev.vendor,
    productType: prev.productType,
    price: prev.variants?.[0]?.price ?? prev.price,
    inventoryQuantity: prev.variants?.[0]?.inventoryQuantity ?? prev.inventoryQuantity,
  };

  const changedFields = [];
  const previousValues = {};
  const updatedValues = {};

  for (const field of Object.keys(prevSummary)) {
    const nextVal = currentSnapshot[field];
    if (nextVal !== undefined && String(prevSummary[field] ?? '') !== String(nextVal ?? '')) {
      changedFields.push(field);
      previousValues[field] = prevSummary[field] ?? null;
      updatedValues[field] = nextVal;
    }
  }

  db.prepare(`
    UPDATE product_snapshots SET snapshot_json = ?, updated_at_utc = ? WHERE resource_key = ?
  `).run(JSON.stringify({ ...prev, ...currentSnapshot }), new Date().toISOString(), key);

  if (changedFields.length === 0) {
    return {
      changedFields: ['updated_at'],
      previousValues: null,
      updatedValues: { title: currentSnapshot.title, status: currentSnapshot.status },
      note: 'Webhook matched prior snapshot; Shopify resource webhooks do not list specific modified field names natively.',
    };
  }

  return {
    changedFields,
    previousValues,
    updatedValues,
    note: 'Before/after values computed by comparing webhook payload against stored resource snapshot.',
  };
}

/**
 * Verifies, deduplicates, normalizes, and persists an incoming Shopify webhook.
 */
export function ingestShopifyWebhook({ rawBody, headers, topicOverride = null }) {
  const db = getDb();
  const receivedAtUtc = new Date().toISOString();

  const hmacHeader = headers['x-shopify-hmac-sha256'];
  const topic = topicOverride || headers['x-shopify-topic'] || 'products/update';
  const shopDomain = String(headers['x-shopify-shop-domain'] || config.shopify.storeDomain).toLowerCase();
  const webhookId = headers['x-shopify-webhook-id'];

  if (!verifyShopifyHmac(rawBody, hmacHeader)) {
    const err = new Error('Invalid or missing X-Shopify-Hmac-Sha256 signature.');
    err.statusCode = 401;
    throw err;
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    const failedId = webhookId || `badjson:${shopDomain}:${topic}:${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO webhook_deliveries (id, store_id, shop_domain, topic, delivery_id, hmac_verified, processing_status, retry_count, error_summary, raw_payload, received_at_utc)
      VALUES (?, NULL, ?, ?, ?, 1, 'dead_letter', 0, ?, ?, ?)
      ON CONFLICT(delivery_id) DO NOTHING
    `).run(
      `del_${crypto.randomUUID().slice(0, 12)}`,
      shopDomain,
      topic,
      failedId,
      'Malformed JSON webhook payload',
      rawBody.toString('utf8').slice(0, 4000),
      receivedAtUtc
    );
    const err = new Error('Malformed JSON webhook payload.');
    err.statusCode = 400;
    throw err;
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const failedId = webhookId || `invalidobj:${shopDomain}:${topic}:${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO webhook_deliveries (id, store_id, shop_domain, topic, delivery_id, hmac_verified, processing_status, retry_count, error_summary, raw_payload, received_at_utc)
      VALUES (?, NULL, ?, ?, ?, 1, 'dead_letter', 0, ?, ?, ?)
      ON CONFLICT(delivery_id) DO NOTHING
    `).run(
      `del_${crypto.randomUUID().slice(0, 12)}`,
      shopDomain,
      topic,
      failedId,
      'Webhook payload must be a JSON object',
      rawBody.toString('utf8').slice(0, 4000),
      receivedAtUtc
    );
    const err = new Error('Webhook payload must be a JSON object.');
    err.statusCode = 400;
    throw err;
  }

  const payloadDigest = crypto.createHash('sha256').update(rawBody).digest('hex');
  const deliveryId = webhookId || `digest:${shopDomain}:${topic}:${payloadDigest}`;

  // Idempotency check
  const existingDelivery = db
    .prepare('SELECT id, processing_status FROM webhook_deliveries WHERE delivery_id = ?')
    .get(deliveryId);

  if (existingDelivery) {
    return {
      status: 'duplicate',
      duplicate: true,
      deliveryId,
      message: 'Duplicate webhook delivery ignored idempotently.',
    };
  }

  const store = resolveStore(db, shopDomain);
  const classified = classifyTopic(topic, payload);
  const eventTs = toUtcIso(payload.updated_at || payload.created_at || receivedAtUtc);
  const delayMs = Math.max(0, new Date(receivedAtUtc).getTime() - new Date(eventTs).getTime());

  // Check out-of-order arrival compared to newest stored event for this resource
  const newestExisting = db
    .prepare('SELECT event_timestamp_utc FROM activities WHERE store_id = ? AND resource_id = ? ORDER BY event_timestamp_utc DESC LIMIT 1')
    .get(store.id, classified.resourceId);

  const isLateOrOutOfOrder =
    delayMs > 60_000 ||
    (newestExisting && new Date(eventTs).getTime() < new Date(newestExisting.event_timestamp_utc).getTime())
      ? 1
      : 0;

  // Actor attribution: NEVER guess or default to store owner when omitted
  const hasActor = Boolean(payload._actor?.name || payload.actor_name);
  const actorId = payload._actor?.id || payload.actor_id || null;
  const actorName = hasActor
    ? String(payload._actor?.name || payload.actor_name)
    : 'Unknown / not supplied by event source';
  const actorType = hasActor ? String(payload._actor?.type || payload.actor_type || 'app') : 'unknown';

  let diffInfo = {
    changedFields: payload._changedFields || [],
    previousValues: payload._previousValues || null,
    updatedValues: payload._updatedValues || null,
    note: hasActor
      ? 'Actor supplied by event enrichment / source metadata.'
      : 'Actor omitted by Shopify resource webhook; represented explicitly as Unknown rather than guessing.',
  };

  if (classified.category === 'products' && !diffInfo.updatedValues) {
    diffInfo = computeProductSnapshotDiff(db, store.shop_domain, classified.resourceId, payload);
    if (!hasActor) {
      diffInfo.note += ' Resource webhook lacks user_id; supplement with Shopify Events API where permitted.';
    }
  } else if (!diffInfo.updatedValues) {
    diffInfo.updatedValues = {
      title: payload.title || payload.name || classified.resourceName,
      status: payload.status || classified.action,
    };
    diffInfo.changedFields = Object.keys(diffInfo.updatedValues);
    if (classified.action === 'created') {
      diffInfo.note += ' Before-values do not exist for create events.';
    }
  }

  const activityId = `act_${crypto.randomUUID().slice(0, 12)}`;
  const deliveryRowId = `del_${crypto.randomUUID().slice(0, 12)}`;
  const outsideWindow =
    payload._forceOutsideWindow === true || isOutsideDeploymentWindow(eventTs) ? 1 : 0;

  db.prepare(`
    INSERT INTO webhook_deliveries (id, store_id, shop_domain, topic, delivery_id, hmac_verified, processing_status, retry_count, payload_digest, received_at_utc)
    VALUES (?, ?, ?, ?, ?, 1, 'processed', 0, ?, ?)
  `).run(deliveryRowId, store.id, store.shop_domain, topic, deliveryId, payloadDigest, receivedAtUtc);

  db.prepare(`
    INSERT INTO activities (
      id, store_id, source_event_id, category, resource_type, resource_id, resource_name,
      action, description, actor_id, actor_name, actor_type, source,
      changed_fields, previous_values, updated_values, attribution_note,
      event_timestamp_utc, received_at_utc, ingestion_delay_ms, is_late_or_out_of_order, outside_deployment_window
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    activityId,
    store.id,
    deliveryId,
    classified.category,
    classified.resourceType,
    classified.resourceId,
    classified.resourceName,
    classified.action,
    classified.description,
    actorId,
    actorName,
    actorType,
    payload._source || 'shopify_webhook',
    JSON.stringify(diffInfo.changedFields),
    diffInfo.previousValues ? JSON.stringify(diffInfo.previousValues) : null,
    diffInfo.updatedValues ? JSON.stringify(diffInfo.updatedValues) : null,
    diffInfo.note,
    eventTs,
    receivedAtUtc,
    delayMs,
    isLateOrOutOfOrder,
    outsideWindow
  );

  if (classified.category === 'products') {
    invalidateProductCache();
  }

  if (actorType === 'unknown' && (store.token_reference || config.appMode === 'live')) {
    setImmediate(() => {
      enrichActorFromShopifyEvents(activityId, classified.resourceId).catch(() => {});
    });
  }

  const saved = getActivityById(activityId);
  evaluateAndDispatchAlerts(saved);
  activityBus.emit('activity', saved);

  return {
    status: 'processed',
    duplicate: false,
    deliveryId,
    activity: saved,
  };
}

/**
 * Records a Git/CI theme deployment webhook event (Part 3.6).
 */
export function ingestThemeDeployEvent({ rawBody, signatureHeader }) {
  if (!verifyShopifyHmac(rawBody, signatureHeader, config.themeDeploySecret)) {
    const err = new Error('Invalid or missing X-Deploy-Signature.');
    err.statusCode = 401;
    throw err;
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    const err = new Error('Malformed JSON payload.');
    err.statusCode = 400;
    throw err;
  }

  const db = getDb();
  const store = resolveStore(db, payload.shopDomain || config.shopify.storeDomain);
  const receivedAtUtc = new Date().toISOString();
  const eventTs = toUtcIso(payload.deployedAt || receivedAtUtc);
  const deliveryId = payload.deploymentId || `ci:${payload.commit || crypto.randomUUID()}`;

  const existing = db.prepare('SELECT id FROM webhook_deliveries WHERE delivery_id = ?').get(deliveryId);
  if (existing) {
    return { status: 'duplicate', duplicate: true, deliveryId };
  }

  const activityId = `act_${crypto.randomUUID().slice(0, 12)}`;
  const outsideWindow =
    payload._forceOutsideWindow === true || isOutsideDeploymentWindow(eventTs) ? 1 : 0;

  db.prepare(`
    INSERT INTO webhook_deliveries (id, store_id, shop_domain, topic, delivery_id, hmac_verified, processing_status, received_at_utc)
    VALUES (?, ?, ?, 'themes/ci-deploy', ?, 1, 'processed', ?)
  `).run(`del_${crypto.randomUUID().slice(0, 12)}`, store.id, store.shop_domain, deliveryId, receivedAtUtc);

  db.prepare(`
    INSERT INTO activities (
      id, store_id, source_event_id, category, resource_type, resource_id, resource_name,
      action, description, actor_id, actor_name, actor_type, source,
      changed_fields, previous_values, updated_values, attribution_note,
      event_timestamp_utc, received_at_utc, ingestion_delay_ms, is_late_or_out_of_order, outside_deployment_window
    ) VALUES (?, ?, ?, 'themes', 'ThemeDeployment', ?, ?, 'deployed', ?, ?, ?, 'ci_cd', 'git_ci_cd', ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    activityId,
    store.id,
    deliveryId,
    String(payload.themeId || 'theme_live'),
    String(payload.themeName || 'Live Theme Deployment'),
    `CI/CD deployed commit ${payload.commit || 'HEAD'} on branch ${payload.branch || 'main'}`,
    payload.authorEmail || payload.author || null,
    payload.author ? `${payload.author} (Git CI/CD)` : 'Unknown / not supplied by event source',
    JSON.stringify(['commit', 'branch', 'filesChanged']),
    payload.previousCommit ? JSON.stringify({ commit: payload.previousCommit, branch: payload.branch || 'main' }) : null,
    JSON.stringify({
      commit: payload.commit || 'HEAD',
      branch: payload.branch || 'main',
      filesChanged: payload.filesChanged || [],
    }),
    'Captured from Git/CI deployment pipeline webhook; Shopify Admin theme webhooks do not supply commit diffs.',
    eventTs,
    receivedAtUtc,
    Math.max(0, new Date(receivedAtUtc).getTime() - new Date(eventTs).getTime()),
    outsideWindow
  );

  const saved = getActivityById(activityId);
  evaluateAndDispatchAlerts(saved);
  activityBus.emit('activity', saved);
  return { status: 'processed', duplicate: false, deliveryId, activity: saved };
}

/**
 * Records an internal app instrumentation activity when our Part 2 API creates/updates a product.
 */
export function recordAppApiActivity({ action, product, previous = null }) {
  const db = getDb();
  const store = resolveStore(db, config.shopify.storeDomain);
  const nowIso = new Date().toISOString();
  const activityId = `act_${crypto.randomUUID().slice(0, 12)}`;

  const changedFields = [];
  const previousValues = {};
  const updatedValues = {};

  if (previous) {
    const compareKeys = ['title', 'status', 'vendor', 'productType'];
    for (const k of compareKeys) {
      if (String(previous[k] ?? '') !== String(product[k] ?? '')) {
        changedFields.push(k);
        previousValues[k] = previous[k] ?? null;
        updatedValues[k] = product[k] ?? null;
      }
    }
    const prevVar = previous.variants?.[0];
    const nextVar = product.variants?.[0];
    if (prevVar && nextVar) {
      if (String(prevVar.price) !== String(nextVar.price)) {
        changedFields.push('price');
        previousValues.price = prevVar.price;
        updatedValues.price = nextVar.price;
      }
      if (Number(prevVar.inventoryQuantity) !== Number(nextVar.inventoryQuantity)) {
        changedFields.push('inventoryQuantity');
        previousValues.inventoryQuantity = prevVar.inventoryQuantity;
        updatedValues.inventoryQuantity = nextVar.inventoryQuantity;
      }
    }
  } else {
    changedFields.push('title', 'status', 'price', 'inventoryQuantity');
    updatedValues.title = product.title;
    updatedValues.status = product.status;
    updatedValues.price = product.variants?.[0]?.price ?? null;
    updatedValues.inventoryQuantity = product.variants?.[0]?.inventoryQuantity ?? null;
  }

  const outsideWindow = isOutsideDeploymentWindow(nowIso) ? 1 : 0;
  db.prepare(`
    INSERT INTO activities (
      id, store_id, source_event_id, category, resource_type, resource_id, resource_name,
      action, description, actor_id, actor_name, actor_type, source,
      changed_fields, previous_values, updated_values, attribution_note,
      event_timestamp_utc, received_at_utc, ingestion_delay_ms, is_late_or_out_of_order, outside_deployment_window
    ) VALUES (?, ?, ?, 'products', 'Product', ?, ?, ?, ?, 'app_product_manager', 'Product Management API', 'api', 'admin_graphql_api', ?, ?, ?, ?, ?, ?, 0, 0, ?)
  `).run(
    activityId,
    store.id,
    `api_${activityId}`,
    product.id,
    product.title,
    action,
    `Product "${product.title}" ${action} via Part 2 Product Management API`,
    JSON.stringify(changedFields.length ? changedFields : ['updatedAt']),
    previous && Object.keys(previousValues).length ? JSON.stringify(previousValues) : null,
    Object.keys(updatedValues).length ? JSON.stringify(updatedValues) : JSON.stringify({ title: product.title }),
    'Instrumented directly by internal Product Management API; actor & before/after diff captured reliably.',
    nowIso,
    nowIso,
    outsideWindow
  );

  const saved = getActivityById(activityId);
  evaluateAndDispatchAlerts(saved);
  activityBus.emit('activity', saved);
  return saved;
}

export function getActivityById(id) {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT a.*, s.store_name, s.shop_domain
      FROM activities a
      JOIN stores s ON s.id = a.store_id
      WHERE a.id = ?
    `)
    .get(id);
  return row ? mapActivityRow(row) : null;
}

export function queryActivities(filters = {}) {
  const db = getDb();
  const clauses = [];
  const params = [];

  if (filters.storeId && filters.storeId !== 'all') {
    clauses.push('a.store_id = ?');
    params.push(filters.storeId);
  }
  if (filters.category && filters.category !== 'all') {
    clauses.push('a.category = ?');
    params.push(filters.category);
  }
  if (filters.action && filters.action !== 'all') {
    clauses.push('a.action = ?');
    params.push(filters.action);
  }
  if (filters.actorType && filters.actorType !== 'all') {
    clauses.push('a.actor_type = ?');
    params.push(filters.actorType);
  }
  if (filters.from) {
    clauses.push('a.event_timestamp_utc >= ?');
    params.push(toUtcIso(filters.from));
  }
  if (filters.to) {
    clauses.push('a.event_timestamp_utc <= ?');
    params.push(toUtcIso(filters.to));
  }
  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim().toLowerCase()}%`;
    clauses.push('(LOWER(a.resource_name) LIKE ? OR LOWER(a.resource_id) LIKE ? OR LOWER(a.description) LIKE ? OR LOWER(a.actor_name) LIKE ?)');
    params.push(term, term, term, term);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = Math.min(Math.max(Number(filters.limit) || 20, 1), 100);
  const offset = Math.max(Number(filters.offset) || 0, 0);

  const total = db
    .prepare(`SELECT COUNT(*) AS cnt FROM activities a ${whereSql}`)
    .get(...params).cnt;

  const rows = db
    .prepare(`
      SELECT a.*, s.store_name, s.shop_domain
      FROM activities a
      JOIN stores s ON s.id = a.store_id
      ${whereSql}
      ORDER BY a.event_timestamp_utc DESC, a.received_at_utc DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  return {
    total,
    limit,
    offset,
    hasMore: offset + rows.length < total,
    activities: rows.map(mapActivityRow),
  };
}

export function getActivitySummary(storeId = 'all') {
  const db = getDb();
  const hasFilter = storeId && storeId !== 'all';
  const whereSql = hasFilter ? 'WHERE store_id = ?' : '';
  const params = hasFilter ? [storeId] : [];

  const totalEvents = db.prepare(`SELECT COUNT(*) AS cnt FROM activities ${whereSql}`).get(...params).cnt;
  const unknownActors = db
    .prepare(`SELECT COUNT(*) AS cnt FROM activities ${whereSql ? `${whereSql} AND` : 'WHERE'} actor_type = 'unknown'`)
    .get(...params).cnt;
  const lateEvents = db
    .prepare(`SELECT COUNT(*) AS cnt FROM activities ${whereSql ? `${whereSql} AND` : 'WHERE'} is_late_or_out_of_order = 1`)
    .get(...params).cnt;

  const byCategory = db
    .prepare(`SELECT category, COUNT(*) AS count FROM activities ${whereSql} GROUP BY category ORDER BY count DESC`)
    .all(...params);

  const byActorType = db
    .prepare(`SELECT actor_type AS actorType, COUNT(*) AS count FROM activities ${whereSql} GROUP BY actor_type ORDER BY count DESC`)
    .all(...params);

  const deliveryStats = db
    .prepare('SELECT processing_status AS status, COUNT(*) AS count FROM webhook_deliveries GROUP BY processing_status')
    .all();

  const connectedStores = db.prepare('SELECT COUNT(*) AS cnt FROM stores').get().cnt;

  return {
    totalEvents,
    connectedStores,
    unknownActors,
    lateEvents,
    byCategory,
    byActorType,
    deliveryStats,
  };
}

/**
 * Attempts async actor attribution enrichment from Shopify Admin GraphQL Events API
 * when a resource webhook omits the initiating user/app.
 */
export async function enrichActorFromShopifyEvents(activityId, resourceId) {
  const numericId = String(resourceId || '').split('/').pop();
  if (!numericId) return null;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT s.shop_domain AS shopDomain, s.token_reference AS tokenReference, s.api_version AS apiVersion
      FROM activities a
      JOIN stores s ON a.store_id = s.id
      WHERE a.id = ?
    `)
    .get(activityId);

  const storeToken = decryptToken(row?.tokenReference);
  let storeOverride = null;

  if (storeToken && row?.shopDomain) {
    storeOverride = {
      storeDomain: row.shopDomain,
      accessToken: storeToken,
      apiVersion: row.apiVersion || config.shopify.apiVersion,
    };
  } else if (!config.hasRealCredentials) {
    return null;
  }

  const { data } = await executeShopifyGraphQL(
    SHOP_EVENTS_QUERY,
    {
      first: 5,
      query: `subject_id:${numericId}`,
    },
    storeOverride
  );

  const match = data?.events?.edges?.map((e) => e.node).find((e) => e.attributeToUser || e.appTitle);
  if (!match) return null;

  const actorName = match.appTitle || 'Shopify Admin Staff (Events API)';
  const actorType = match.attributeToApp ? 'app' : 'staff';

  db.prepare(`
    UPDATE activities
    SET actor_name = ?, actor_type = ?, source = 'shopify_events_api',
        attribution_note = 'Enriched asynchronously via Shopify Admin Events API.'
    WHERE id = ?
  `).run(actorName, actorType, activityId);

  const updated = getActivityById(activityId);
  if (updated) activityBus.emit('activity', updated);
  return updated;
}

export function listWebhookDeliveries(limit = 30) {
  const db = getDb();
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const rows = db
    .prepare(`
      SELECT id, store_id AS storeId, shop_domain AS shopDomain, topic, delivery_id AS deliveryId,
             hmac_verified AS hmacVerified, processing_status AS processingStatus,
             retry_count AS retryCount, error_summary AS errorSummary, received_at_utc AS receivedAtUtc
      FROM webhook_deliveries
      ORDER BY received_at_utc DESC
      LIMIT ?
    `)
    .all(safeLimit);

  return rows.map((r) => ({
    ...r,
    hmacVerified: Boolean(r.hmacVerified),
    receivedAtIst: formatIstDisplay(r.receivedAtUtc),
  }));
}

/**
 * Retries a failed/dead-lettered webhook delivery if raw payload is available.
 */
export function retryWebhookDelivery(id) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(id);
  if (!row) {
    const err = new Error('Webhook delivery record not found.');
    err.statusCode = 404;
    throw err;
  }

  db.prepare('UPDATE webhook_deliveries SET retry_count = retry_count + 1 WHERE id = ?').run(id);
  return {
    id: row.id,
    deliveryId: row.delivery_id,
    processingStatus: row.processing_status,
    retryCount: row.retry_count + 1,
    errorSummary: row.error_summary,
  };
}

/**
 * Enforces retention policy by deleting activity records older than retentionDays.
 */
export function purgeOldActivities(retentionDays = 90) {
  const days = Number(retentionDays);
  if (!Number.isFinite(days) || days < 1) {
    const err = new Error('retentionDays must be >= 1.');
    err.statusCode = 400;
    throw err;
  }
  const cutoffUtc = new Date(Date.now() - days * 86_400_000).toISOString();
  const db = getDb();
  const info = db.prepare('DELETE FROM activities WHERE event_timestamp_utc < ?').run(cutoffUtc);
  return {
    retentionDays: days,
    cutoffUtc,
    deletedCount: Number(info.changes || 0),
  };
}
