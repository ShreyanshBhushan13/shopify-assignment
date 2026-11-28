import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate test DB in OS temp directory so dev database stays untouched
const tmpDb = path.join(os.tmpdir(), `shopify-assignment-test-${Date.now()}.sqlite`);
process.env.DATABASE_PATH = tmpDb;
process.env.APP_MODE = 'sandbox';
process.env.SHOPIFY_WEBHOOK_SECRET = 'test_webhook_secret_123';
process.env.THEME_DEPLOY_WEBHOOK_SECRET = 'test_deploy_secret_456';

const { createApp } = await import('../backend/server.js');
const { closeDb } = await import('../backend/db/database.js');
const { signShopifyHmac } = await import('../backend/utils/crypto.js');

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, () => resolve(s));
});
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

test.after(() => {
  server.close();
  closeDb();
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
});

test('GET /api/health returns configuration & IST timezone', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.mode, 'sandbox');
  assert.equal(body.timezoneDisplay, 'Asia/Kolkata (IST)');
});

test('GET /api/products supports cursor pagination and status filtering', async () => {
  const page1Res = await fetch(`${baseUrl}/api/products?limit=2&status=ACTIVE`);
  assert.equal(page1Res.status, 200);
  const page1 = await page1Res.json();
  assert.equal(page1.products.length, 2);
  assert.equal(page1.pageInfo.hasNextPage, true);
  assert.ok(page1.pageInfo.endCursor);
  assert.ok(page1.products.every((p) => p.status === 'ACTIVE'));

  const page2Res = await fetch(
    `${baseUrl}/api/products?limit=2&status=ACTIVE&after=${encodeURIComponent(page1.pageInfo.endCursor)}`
  );
  const page2 = await page2Res.json();
  assert.ok(page2.products.length >= 1);
  assert.notEqual(page2.products[0].id, page1.products[0].id);
});

test('POST /api/products validates payload and creates product with inventory + audit log', async () => {
  const badRes = await fetch(`${baseUrl}/api/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '' }),
  });
  assert.equal(badRes.status, 400);

  const createRes = await fetch(`${baseUrl}/api/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Test Merino Scarf',
      price: 88,
      inventoryQuantity: 15,
      status: 'ACTIVE',
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.product.title, 'Test Merino Scarf');
  assert.equal(created.product.variants[0].inventoryQuantity, 15);
  assert.ok(created.auditActivityId);
});

test('PUT /api/products/:id updates pricing, inventory, and records before/after diff', async () => {
  const res = await fetch(`${baseUrl}/api/products/8101001`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      price: 139.5,
      inventoryQuantity: 50,
    }),
  });
  assert.equal(res.status, 200);
  const updated = await res.json();
  assert.equal(updated.product.variants[0].price, '139.50');
  assert.equal(updated.product.variants[0].inventoryQuantity, 50);

  const actRes = await fetch(`${baseUrl}/api/activities/${updated.auditActivityId}`);
  const { activity } = await actRes.json();
  assert.ok(activity.changedFields.includes('price'));
  assert.ok(activity.changedFields.includes('inventoryQuantity'));
  assert.ok(activity.eventTimestampIst.includes('IST'));
});

test('POST /api/webhooks/products-update rejects invalid HMAC and deduplicates valid deliveries', async () => {
  const rawPayload = JSON.stringify({
    id: 8101002,
    admin_graphql_api_id: 'gid://shopify/Product/8101002',
    title: 'Brushed Brass Desk Lamp',
    status: 'active',
    variants: [{ price: '225.00', inventory_quantity: 12 }],
  });

  const badRes = await fetch(`${baseUrl}/api/webhooks/products-update`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Hmac-Sha256': 'invalid_signature',
    },
    body: rawPayload,
  });
  assert.equal(badRes.status, 401);

  const validHmac = signShopifyHmac(rawPayload, 'test_webhook_secret_123');
  const deliveryId = `wh_idemp_${Date.now()}`;

  const firstRes = await fetch(`${baseUrl}/api/webhooks/products-update`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Hmac-Sha256': validHmac,
      'X-Shopify-Webhook-Id': deliveryId,
      'X-Shopify-Shop-Domain': 'sandbox-atelier.myshopify.com',
    },
    body: rawPayload,
  });
  assert.equal(firstRes.status, 200);
  const firstBody = await firstRes.json();
  assert.equal(firstBody.status, 'processed');
  assert.equal(firstBody.activity.actorType, 'unknown');
  assert.equal(firstBody.activity.actorName, 'Unknown / not supplied by event source');

  // Second identical delivery must be idempotent
  const dupRes = await fetch(`${baseUrl}/api/webhooks/products-update`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Hmac-Sha256': validHmac,
      'X-Shopify-Webhook-Id': deliveryId,
      'X-Shopify-Shop-Domain': 'sandbox-atelier.myshopify.com',
    },
    body: rawPayload,
  });
  assert.equal(dupRes.status, 200);
  const dupBody = await dupRes.json();
  assert.equal(dupBody.duplicate, true);
});

test('Multi-store onboarding, CI/CD theme deploy webhook, and CSV export work end-to-end', async () => {
  const storeRes = await fetch(`${baseUrl}/api/stores/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      storeName: 'Osaka Flagship',
      shopDomain: 'osaka-flagship.myshopify.com',
      accessToken: 'shpat_secret_never_exposed_1234',
    }),
  });
  assert.equal(storeRes.status, 201);
  const { store } = await storeRes.json();
  assert.ok(!JSON.stringify(store).includes('shpat_secret_never_exposed_1234'));

  const deployRaw = JSON.stringify({
    shopDomain: 'osaka-flagship.myshopify.com',
    themeId: 'theme_9912',
    themeName: 'Osaka Dawn',
    commit: 'abc1234',
    branch: 'main',
    author: 'Kenji Sato',
    filesChanged: ['sections/multipurpose-listing.liquid'],
  });
  const deploySig = signShopifyHmac(deployRaw, 'test_deploy_secret_456');
  const deployRes = await fetch(`${baseUrl}/api/webhooks/theme-deploy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Deploy-Signature': deploySig,
    },
    body: deployRaw,
  });
  assert.equal(deployRes.status, 200);

  const csvRes = await fetch(`${baseUrl}/api/activities/export`);
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('Event Time (IST)'));
  assert.ok(csvText.includes('Osaka Flagship'));
});

test('Read caching, bulk update, DLQ logging, tenant authorization, off-hours flag, and retention purge work', async () => {
  // 1. Read cache HIT & invalidation
  const firstRead = await (await fetch(`${baseUrl}/api/products?limit=2&status=ACTIVE`)).json();
  assert.equal(firstRead.cached, false);
  const secondRead = await (await fetch(`${baseUrl}/api/products?limit=2&status=ACTIVE`)).json();
  assert.equal(secondRead.cached, true);

  // 2. Bulk update invalidates cache and creates audit entries
  const bulkRes = await fetch(`${baseUrl}/api/products/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ids: ['gid://shopify/Product/8101001', 'gid://shopify/Product/8101002'],
      status: 'ACTIVE',
    }),
  });
  assert.equal(bulkRes.status, 200);
  const bulkBody = await bulkRes.json();
  assert.equal(bulkBody.updatedCount, 2);

  const afterBulkRead = await (await fetch(`${baseUrl}/api/products?limit=2&status=ACTIVE`)).json();
  assert.equal(afterBulkRead.cached, false);

  // 3. Dead-letter logging & delivery retry
  const badJson = '{invalid_json';
  const badJsonHmac = signShopifyHmac(badJson, 'test_webhook_secret_123');
  const dlqRes = await fetch(`${baseUrl}/api/webhooks/shopify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Hmac-Sha256': badJsonHmac,
      'X-Shopify-Webhook-Id': 'dlq_test_01',
    },
    body: badJson,
  });
  assert.equal(dlqRes.status, 400);

  const { deliveries } = await (await fetch(`${baseUrl}/api/webhooks/deliveries`)).json();
  const dlqRow = deliveries.find((d) => d.deliveryId === 'dlq_test_01');
  assert.equal(dlqRow.processingStatus, 'dead_letter');

  const retryRes = await fetch(`${baseUrl}/api/webhooks/deliveries/${dlqRow.id}/retry`, { method: 'POST' });
  assert.equal(retryRes.status, 200);
  const retryBody = await retryRes.json();
  assert.equal(retryBody.delivery.retryCount, 1);

  // 4. Tenant-scoped authorization rejects cross-store requests
  const forbiddenRes = await fetch(`${baseUrl}/api/activities?storeId=store_flagship`, {
    headers: { 'X-Tenant-Scope': 'store_primary' },
  });
  assert.equal(forbiddenRes.status, 403);

  const allowedRes = await fetch(`${baseUrl}/api/activities`, {
    headers: { 'X-Tenant-Scope': 'store_primary' },
  });
  assert.equal(allowedRes.status, 200);
  const allowedBody = await allowedRes.json();
  assert.ok(allowedBody.activities.every((a) => a.storeId === 'store_primary'));

  // 5. Off-hours flag + high-risk Slack/Email alert dispatch + retention purge
  const simRes = await fetch(`${baseUrl}/api/webhooks/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: 'discounts/update',
      payload: { id: 9911, code: 'NIGHT20', _forceOutsideWindow: true },
    }),
  });
  const simBody = await simRes.json();
  assert.equal(simBody.activity.outsideDeploymentWindow, true);

  const alertsRes = await fetch(`${baseUrl}/api/activities/alerts`);
  assert.equal(alertsRes.status, 200);
  const { alerts } = await alertsRes.json();
  assert.ok(alerts.some((a) => a.activityId === simBody.activity.id && a.channel === 'slack'));
  assert.ok(alerts.some((a) => a.activityId === simBody.activity.id && a.channel === 'email'));

  const purgeRes = await fetch(`${baseUrl}/api/activities/retention/purge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ retentionDays: 90 }),
  });
  assert.equal(purgeRes.status, 200);
  const purgeBody = await purgeRes.json();
  assert.equal(purgeBody.retentionDays, 90);
});
