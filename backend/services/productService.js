import { config } from '../config/env.js';
import { getDb } from '../db/database.js';
import {
  PRODUCTS_QUERY,
  PRODUCT_BY_ID_QUERY,
  LOCATIONS_QUERY,
} from '../graphql/queries.js';
import {
  PRODUCT_CREATE_MUTATION,
  PRODUCT_UPDATE_MUTATION,
  VARIANTS_BULK_UPDATE_MUTATION,
  INVENTORY_ITEM_UPDATE_MUTATION,
  INVENTORY_ACTIVATE_MUTATION,
  INVENTORY_SET_QUANTITIES_MUTATION,
} from '../graphql/mutations.js';
import { executeShopifyGraphQL, ShopifyApiError } from './shopifyClient.js';

const VALID_STATUSES = new Set(['ACTIVE', 'DRAFT', 'ARCHIVED']);
const READ_CACHE_TTL_MS = 15_000;
const productReadCache = new Map();

export function invalidateProductCache() {
  productReadCache.clear();
}

export function normalizeProductGid(id) {
  if (!id) return '';
  const raw = decodeURIComponent(String(id)).trim();
  if (raw.startsWith('gid://shopify/Product/')) return raw;
  if (/^\d+$/.test(raw)) return `gid://shopify/Product/${raw}`;
  return raw;
}

function mapLiveProductNode(node, resolvedLocationId = null) {
  const variants = (node.variants?.edges || []).map(({ node: v }) => ({
    id: v.id,
    title: v.title,
    sku: v.sku || '',
    price: v.price,
    compareAtPrice: v.compareAtPrice || null,
    inventoryItemId: v.inventoryItem?.id || null,
    inventoryQuantity: v.inventoryQuantity ?? 0,
    locationId:
      v.inventoryItem?.inventoryLevels?.edges?.[0]?.node?.location?.id ||
      resolvedLocationId ||
      '',
  }));

  return {
    id: node.id,
    title: node.title,
    handle: node.handle || '',
    description: node.description || '',
    status: node.status,
    vendor: node.vendor || '',
    productType: node.productType || '',
    tags: node.tags || [],
    imageUrl: node.featuredMedia?.image?.url || '',
    updatedAt: node.updatedAt,
    variants,
  };
}

function mapSandboxRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    vendor: row.vendor,
    productType: row.product_type,
    tags: JSON.parse(row.tags || '[]'),
    imageUrl: row.image_url || '',
    updatedAt: row.updated_at_utc,
    variants: JSON.parse(row.variants_json || '[]'),
  };
}

let cachedLiveLocationId = null;

function sanitizeLiveLocationId(rawLocationId) {
  if (!rawLocationId) return null;
  const trimmed = String(rawLocationId).trim();
  if (!trimmed || trimmed === 'gid://shopify/Location/9001001') return null;
  return trimmed;
}

async function resolveDefaultLocationId() {
  const envLocationId = sanitizeLiveLocationId(process.env.SHOPIFY_DEFAULT_LOCATION_ID);
  if (envLocationId) {
    return envLocationId;
  }
  if (cachedLiveLocationId) {
    return cachedLiveLocationId;
  }
  const res = await executeShopifyGraphQL(LOCATIONS_QUERY, { first: 10 });
  const edges = res.data?.locations?.edges || [];
  const active =
    edges.find((e) => e.node.isActive && e.node.fulfillsOnlineOrders) ||
    edges.find((e) => e.node.isActive) ||
    edges[0];
  if (!active?.node?.id) {
    throw new ShopifyApiError('No active Shopify location found for inventory operations.', 422);
  }
  cachedLiveLocationId = active.node.id;
  return cachedLiveLocationId;
}

/**
 * Ensures an InventoryItem is tracked and stocked at the target Location before setting its quantity.
 */
async function setLiveInventoryQuantity({ inventoryItem, locationId, quantity }) {
  if (inventoryItem.tracked === false) {
    const trackRes = await executeShopifyGraphQL(INVENTORY_ITEM_UPDATE_MUTATION, {
      id: inventoryItem.id,
      input: { tracked: true },
    });
    const trackErrs = trackRes.data?.inventoryItemUpdate?.userErrors || [];
    if (trackErrs.length) {
      throw new ShopifyApiError(
        `Inventory tracking update failed: ${trackErrs.map((e) => e.message).join('; ')}`,
        422,
        trackErrs
      );
    }
  }

  const activateAtLocation = async () => {
    const actRes = await executeShopifyGraphQL(INVENTORY_ACTIVATE_MUTATION, {
      inventoryItemId: inventoryItem.id,
      locationId,
    });
    const actErrs = actRes.data?.inventoryActivate?.userErrors || [];
    if (actErrs.length) {
      throw new ShopifyApiError(
        `Inventory activation failed: ${actErrs.map((e) => e.message).join('; ')}`,
        422,
        actErrs
      );
    }
  };

  const isAlreadyStocked = Boolean(
    inventoryItem.inventoryLevels?.edges?.some((e) => e.node?.location?.id === locationId)
  );
  if (!isAlreadyStocked) {
    await activateAtLocation();
  }

  const runSetQuantities = () =>
    executeShopifyGraphQL(INVENTORY_SET_QUANTITIES_MUTATION, {
      input: {
        name: 'available',
        reason: 'correction',
        ignoreCompareQuantity: true,
        quantities: [
          {
            inventoryItemId: inventoryItem.id,
            locationId,
            quantity,
          },
        ],
      },
    });

  let invRes = await runSetQuantities();
  let invErrs = invRes.data?.inventorySetQuantities?.userErrors || [];

  const needsActivation = invErrs.some(
    (e) =>
      e.code === 'ITEM_NOT_STOCKED_AT_LOCATION' ||
      String(e.message || '').toLowerCase().includes('not stocked at the location')
  );
  if (needsActivation && isAlreadyStocked) {
    await activateAtLocation();
    invRes = await runSetQuantities();
    invErrs = invRes.data?.inventorySetQuantities?.userErrors || [];
  }

  if (invErrs.length) {
    throw new ShopifyApiError(
      `Inventory update failed: ${invErrs.map((e) => e.message).join('; ')}`,
      422,
      invErrs
    );
  }
}

function saveProductSnapshot(db, shopDomain, product) {
  const key = `${shopDomain}:product:${product.id}`;
  db.prepare(`
    INSERT INTO product_snapshots (resource_key, snapshot_json, updated_at_utc)
    VALUES (?, ?, ?)
    ON CONFLICT(resource_key) DO UPDATE SET
      snapshot_json = excluded.snapshot_json,
      updated_at_utc = excluded.updated_at_utc
  `).run(key, JSON.stringify(product), new Date().toISOString());
}

/**
 * Lists products with cursor pagination, status filtering, and optional search.
 */
export async function listProducts({ limit = 8, after = null, status = null, search = null } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 8, 1), 50);
  const normalizedStatus = status ? String(status).toUpperCase() : null;
  if (normalizedStatus && !VALID_STATUSES.has(normalizedStatus)) {
    throw new ShopifyApiError(`Invalid status filter "${status}". Must be ACTIVE, DRAFT, or ARCHIVED.`, 400);
  }

  const cacheKey = `${config.appMode}:${safeLimit}:${after || ''}:${normalizedStatus || 'ALL'}:${(search || '').trim().toLowerCase()}`;
  const cachedEntry = productReadCache.get(cacheKey);
  if (cachedEntry && Date.now() - cachedEntry.ts < READ_CACHE_TTL_MS) {
    return { ...cachedEntry.data, cached: true };
  }

  if (config.appMode === 'live') {
    const queryParts = [];
    if (normalizedStatus) queryParts.push(`status:${normalizedStatus.toLowerCase()}`);
    if (search) queryParts.push(search.trim());
    const queryString = queryParts.length ? queryParts.join(' AND ') : null;

    const { data, extensions } = await executeShopifyGraphQL(PRODUCTS_QUERY, {
      first: safeLimit,
      after: after || null,
      query: queryString,
    });

    const defaultLocationId = await resolveDefaultLocationId().catch(() => null);
    const conn = data.products;
    const products = conn.edges.map((edge) => mapLiveProductNode(edge.node, defaultLocationId));
    const db = getDb();
    for (const p of products) {
      saveProductSnapshot(db, config.shopify.storeDomain, p);
    }

    const result = {
      mode: 'live',
      apiVersion: config.shopify.apiVersion,
      storeDomain: config.shopify.storeDomain,
      pageInfo: conn.pageInfo,
      products,
      rateLimit: extensions?.cost?.throttleStatus || null,
      cached: false,
    };
    productReadCache.set(cacheKey, { ts: Date.now(), data: result });
    return result;
  }

  // Sandbox Mode (SQLite-backed cursor pagination)
  const db = getDb();
  const clauses = [];
  const params = [];

  if (normalizedStatus) {
    clauses.push('status = ?');
    params.push(normalizedStatus);
  }
  if (search && search.trim()) {
    const term = `%${search.trim().toLowerCase()}%`;
    clauses.push('(LOWER(title) LIKE ? OR LOWER(vendor) LIKE ? OR LOWER(product_type) LIKE ? OR LOWER(tags) LIKE ?)');
    params.push(term, term, term, term);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const allRows = db
    .prepare(`SELECT * FROM sandbox_products ${whereSql} ORDER BY updated_at_utc DESC, id DESC`)
    .all(...params);

  let startIndex = 0;
  if (after) {
    const decoded = Buffer.from(after, 'base64').toString('utf8');
    const idx = allRows.findIndex((r) => r.id === decoded);
    if (idx >= 0) startIndex = idx + 1;
  }

  const slice = allRows.slice(startIndex, startIndex + safeLimit);
  const hasNextPage = startIndex + safeLimit < allRows.length;
  const hasPreviousPage = startIndex > 0;
  const encodeCursor = (id) => Buffer.from(id, 'utf8').toString('base64');

  const products = slice.map(mapSandboxRow);
  for (const p of products) {
    saveProductSnapshot(db, config.shopify.storeDomain, p);
  }

  const result = {
    mode: 'sandbox',
    apiVersion: config.shopify.apiVersion,
    storeDomain: config.shopify.storeDomain,
    totalCount: allRows.length,
    pageInfo: {
      hasNextPage,
      hasPreviousPage,
      startCursor: slice.length ? encodeCursor(slice[0].id) : null,
      endCursor: slice.length ? encodeCursor(slice[slice.length - 1].id) : null,
    },
    products,
    cached: false,
  };
  productReadCache.set(cacheKey, { ts: Date.now(), data: result });
  return result;
}

/**
 * Creates a product, updates its default variant pricing/SKU, and sets inventory quantity
 * using the separate InventoryItem + Location context.
 */
export async function createProduct(payload) {
  if (!payload?.title || !String(payload.title).trim()) {
    throw new ShopifyApiError('Product "title" is required.', 400);
  }

  const status = payload.status ? String(payload.status).toUpperCase() : 'ACTIVE';
  if (!VALID_STATUSES.has(status)) {
    throw new ShopifyApiError('Invalid "status". Allowed: ACTIVE, DRAFT, ARCHIVED.', 400);
  }

  const priceNum = payload.price !== undefined && payload.price !== '' ? Number(payload.price) : 0;
  if (Number.isNaN(priceNum) || priceNum < 0) {
    throw new ShopifyApiError('"price" must be a non-negative number.', 400);
  }

  const qty = payload.inventoryQuantity !== undefined ? Number(payload.inventoryQuantity) : 0;
  if (!Number.isInteger(qty) || qty < 0) {
    throw new ShopifyApiError('"inventoryQuantity" must be a non-negative integer.', 400);
  }

  const tags = Array.isArray(payload.tags)
    ? payload.tags.map((t) => String(t).trim()).filter(Boolean)
    : typeof payload.tags === 'string'
      ? payload.tags.split(',').map((t) => t.trim()).filter(Boolean)
      : [];

  if (config.appMode === 'live') {
    const createRes = await executeShopifyGraphQL(PRODUCT_CREATE_MUTATION, {
      product: {
        title: String(payload.title).trim(),
        descriptionHtml: payload.description ? String(payload.description) : '',
        vendor: payload.vendor ? String(payload.vendor).trim() : '',
        productType: payload.productType ? String(payload.productType).trim() : '',
        status,
        tags,
      },
    });

    const userErrors = createRes.data?.productCreate?.userErrors || [];
    if (userErrors.length) {
      throw new ShopifyApiError('Shopify rejected productCreate.', 422, userErrors);
    }

    const created = createRes.data.productCreate.product;
    const defaultVariant = created.variants?.edges?.[0]?.node;

    if (defaultVariant) {
      const variantUpdateRes = await executeShopifyGraphQL(VARIANTS_BULK_UPDATE_MUTATION, {
        productId: created.id,
        variants: [
          {
            id: defaultVariant.id,
            price: priceNum.toFixed(2),
            ...(payload.compareAtPrice ? { compareAtPrice: Number(payload.compareAtPrice).toFixed(2) } : {}),
            ...(payload.sku ? { inventoryItem: { sku: String(payload.sku).trim(), tracked: true } } : { inventoryItem: { tracked: true } }),
          },
        ],
      });
      const vErrs = variantUpdateRes.data?.productVariantsBulkUpdate?.userErrors || [];
      if (vErrs.length) {
        throw new ShopifyApiError('Product created, but variant pricing update failed.', 422, vErrs);
      }

      if (defaultVariant.inventoryItem?.id && qty >= 0) {
        const locationId = sanitizeLiveLocationId(payload.locationId) || (await resolveDefaultLocationId());
        await setLiveInventoryQuantity({
          inventoryItem: { id: defaultVariant.inventoryItem.id, tracked: true },
          locationId,
          quantity: qty,
        });
      }
    }

    const refreshed = await executeShopifyGraphQL(PRODUCT_BY_ID_QUERY, { id: created.id });
    const mapped = mapLiveProductNode(refreshed.data.product, await resolveDefaultLocationId().catch(() => null));
    saveProductSnapshot(getDb(), config.shopify.storeDomain, mapped);
    invalidateProductCache();
    return { mode: 'live', product: mapped };
  }

  // Sandbox Mode
  const db = getDb();
  const suffix = Date.now().toString().slice(-7);
  const productId = `gid://shopify/Product/81${suffix}`;
  const variantId = `gid://shopify/ProductVariant/41${suffix}`;
  const inventoryItemId = `gid://shopify/InventoryItem/51${suffix}`;
  const nowIso = new Date().toISOString();

  const variants = [
    {
      id: variantId,
      title: payload.variantTitle || 'Default Title',
      sku: payload.sku ? String(payload.sku).trim() : `SKU-${suffix}`,
      price: priceNum.toFixed(2),
      compareAtPrice: payload.compareAtPrice ? Number(payload.compareAtPrice).toFixed(2) : null,
      inventoryItemId,
      inventoryQuantity: qty,
      locationId: payload.locationId || config.shopify.defaultLocationId,
    },
  ];

  db.prepare(`
    INSERT INTO sandbox_products (id, title, description, vendor, product_type, status, tags, image_url, variants_json, updated_at_utc)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    productId,
    String(payload.title).trim(),
    payload.description ? String(payload.description) : '',
    payload.vendor ? String(payload.vendor).trim() : 'Atelier Nord',
    payload.productType ? String(payload.productType).trim() : 'General',
    status,
    JSON.stringify(tags),
    payload.imageUrl || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
    JSON.stringify(variants),
    nowIso
  );

  const createdRow = db.prepare('SELECT * FROM sandbox_products WHERE id = ?').get(productId);
  const product = mapSandboxRow(createdRow);
  saveProductSnapshot(db, config.shopify.storeDomain, product);
  invalidateProductCache();
  return { mode: 'sandbox', product };
}

/**
 * Updates product fields, variant pricing, and inventory quantities via InventoryItem + Location.
 */
export async function updateProduct(rawId, payload) {
  const productId = normalizeProductGid(rawId);
  if (!productId) {
    throw new ShopifyApiError('Product ID is required.', 400);
  }

  if (payload.status && !VALID_STATUSES.has(String(payload.status).toUpperCase())) {
    throw new ShopifyApiError('Invalid "status". Allowed: ACTIVE, DRAFT, ARCHIVED.', 400);
  }

  if (payload.price !== undefined && (Number.isNaN(Number(payload.price)) || Number(payload.price) < 0)) {
    throw new ShopifyApiError('"price" must be a non-negative number.', 400);
  }

  if (
    payload.inventoryQuantity !== undefined &&
    (!Number.isInteger(Number(payload.inventoryQuantity)) || Number(payload.inventoryQuantity) < 0)
  ) {
    throw new ShopifyApiError('"inventoryQuantity" must be a non-negative integer.', 400);
  }

  if (config.appMode === 'live') {
    const existingRes = await executeShopifyGraphQL(PRODUCT_BY_ID_QUERY, { id: productId });
    const existing = existingRes.data?.product;
    if (!existing) {
      throw new ShopifyApiError(`Product ${productId} not found in Shopify store.`, 404);
    }

    const productInput = { id: productId };
    if (payload.title !== undefined) productInput.title = String(payload.title).trim();
    if (payload.description !== undefined) productInput.descriptionHtml = String(payload.description);
    if (payload.vendor !== undefined) productInput.vendor = String(payload.vendor).trim();
    if (payload.productType !== undefined) productInput.productType = String(payload.productType).trim();
    if (payload.status !== undefined) productInput.status = String(payload.status).toUpperCase();
    if (payload.tags !== undefined) {
      productInput.tags = Array.isArray(payload.tags)
        ? payload.tags
        : String(payload.tags).split(',').map((t) => t.trim()).filter(Boolean);
    }

    const updateRes = await executeShopifyGraphQL(PRODUCT_UPDATE_MUTATION, { product: productInput });
    const uErrs = updateRes.data?.productUpdate?.userErrors || [];
    if (uErrs.length) {
      throw new ShopifyApiError('Shopify rejected productUpdate.', 422, uErrs);
    }

    const targetVariant =
      existing.variants?.edges?.find((e) => e.node.id === payload.variantId)?.node ||
      existing.variants?.edges?.[0]?.node;

    if (targetVariant && (payload.price !== undefined || payload.compareAtPrice !== undefined)) {
      const vInput = { id: targetVariant.id };
      if (payload.price !== undefined) vInput.price = Number(payload.price).toFixed(2);
      if (payload.compareAtPrice !== undefined) {
        vInput.compareAtPrice = payload.compareAtPrice === null ? null : Number(payload.compareAtPrice).toFixed(2);
      }

      const vRes = await executeShopifyGraphQL(VARIANTS_BULK_UPDATE_MUTATION, {
        productId,
        variants: [vInput],
      });
      const vErrs = vRes.data?.productVariantsBulkUpdate?.userErrors || [];
      if (vErrs.length) {
        throw new ShopifyApiError('Variant price update failed.', 422, vErrs);
      }
    }

    if (targetVariant?.inventoryItem?.id && payload.inventoryQuantity !== undefined) {
      const locationId =
        sanitizeLiveLocationId(payload.locationId) ||
        targetVariant.inventoryItem.inventoryLevels?.edges?.[0]?.node?.location?.id ||
        (await resolveDefaultLocationId());

      await setLiveInventoryQuantity({
        inventoryItem: targetVariant.inventoryItem,
        locationId,
        quantity: Number(payload.inventoryQuantity),
      });
    }

    const refreshed = await executeShopifyGraphQL(PRODUCT_BY_ID_QUERY, { id: productId });
    const mapped = mapLiveProductNode(refreshed.data.product, await resolveDefaultLocationId().catch(() => null));
    saveProductSnapshot(getDb(), config.shopify.storeDomain, mapped);
    invalidateProductCache();
    return { mode: 'live', product: mapped };
  }

  // Sandbox Mode
  const db = getDb();
  const row = db.prepare('SELECT * FROM sandbox_products WHERE id = ?').get(productId);
  if (!row) {
    throw new ShopifyApiError(`Product ${productId} not found.`, 404);
  }

  const prevProduct = mapSandboxRow(row);
  const variants = [...prevProduct.variants];
  if (variants.length > 0) {
    const idx = payload.variantId ? Math.max(0, variants.findIndex((v) => v.id === payload.variantId)) : 0;
    const target = { ...variants[idx] };
    if (payload.price !== undefined) target.price = Number(payload.price).toFixed(2);
    if (payload.compareAtPrice !== undefined) {
      target.compareAtPrice =
        payload.compareAtPrice === null || payload.compareAtPrice === ''
          ? null
          : Number(payload.compareAtPrice).toFixed(2);
    }
    if (payload.inventoryQuantity !== undefined) {
      target.inventoryQuantity = Number(payload.inventoryQuantity);
      target.locationId = payload.locationId || target.locationId || config.shopify.defaultLocationId;
    }
    variants[idx] = target;
  }

  const nextTags =
    payload.tags !== undefined
      ? Array.isArray(payload.tags)
        ? payload.tags
        : String(payload.tags).split(',').map((t) => t.trim()).filter(Boolean)
      : prevProduct.tags;

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE sandbox_products
    SET title = ?, description = ?, vendor = ?, product_type = ?, status = ?, tags = ?, variants_json = ?, updated_at_utc = ?
    WHERE id = ?
  `).run(
    payload.title !== undefined ? String(payload.title).trim() : prevProduct.title,
    payload.description !== undefined ? String(payload.description) : prevProduct.description,
    payload.vendor !== undefined ? String(payload.vendor).trim() : prevProduct.vendor,
    payload.productType !== undefined ? String(payload.productType).trim() : prevProduct.productType,
    payload.status !== undefined ? String(payload.status).toUpperCase() : prevProduct.status,
    JSON.stringify(nextTags),
    JSON.stringify(variants),
    nowIso,
    productId
  );

  const updatedRow = db.prepare('SELECT * FROM sandbox_products WHERE id = ?').get(productId);
  const updatedProduct = mapSandboxRow(updatedRow);
  saveProductSnapshot(db, config.shopify.storeDomain, updatedProduct);
  invalidateProductCache();

  return { mode: 'sandbox', previous: prevProduct, product: updatedProduct };
}

/**
 * Bulk updates status, price, or inventory across multiple products.
 */
export async function bulkUpdateProducts({ ids, status, price, inventoryQuantity }) {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ShopifyApiError('"ids" must be a non-empty array of product IDs.', 400);
  }
  const results = [];
  const errors = [];

  for (const id of ids.slice(0, 25)) {
    try {
      const updatePayload = {};
      if (status !== undefined) updatePayload.status = status;
      if (price !== undefined) updatePayload.price = price;
      if (inventoryQuantity !== undefined) updatePayload.inventoryQuantity = inventoryQuantity;
      const res = await updateProduct(id, updatePayload);
      results.push(res);
    } catch (err) {
      errors.push({ id, error: err.message });
    }
  }

  invalidateProductCache();
  return {
    updatedCount: results.length,
    failedCount: errors.length,
    results,
    errors,
  };
}
