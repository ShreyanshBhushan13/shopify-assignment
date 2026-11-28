import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config/env.js';
import { encryptToken, maskToken } from '../utils/crypto.js';

let dbInstance = null;

/**
 * Opens (or initializes) the SQLite database and runs schema.sql + initial demo seed.
 */
export function getDb(customPath = config.databasePath) {
  if (dbInstance && customPath === config.databasePath) {
    return dbInstance;
  }

  fs.mkdirSync(path.dirname(customPath), { recursive: true });
  const db = new DatabaseSync(customPath);
  const schemaPath = path.join(config.projectRoot, 'backend', 'db', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  ensureMigrations(db);
  seedIfEmpty(db);

  if (customPath === config.databasePath) {
    dbInstance = db;
  }
  return db;
}

function ensureMigrations(db) {
  const actCols = db.prepare('PRAGMA table_info(activities)').all().map((c) => c.name);
  if (!actCols.includes('outside_deployment_window')) {
    db.exec('ALTER TABLE activities ADD COLUMN outside_deployment_window INTEGER NOT NULL DEFAULT 0');
  }
  const delivCols = db.prepare('PRAGMA table_info(webhook_deliveries)').all().map((c) => c.name);
  if (!delivCols.includes('raw_payload')) {
    db.exec('ALTER TABLE webhook_deliveries ADD COLUMN raw_payload TEXT');
  }
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function seedIfEmpty(db) {
  const storeCount = db.prepare('SELECT COUNT(*) AS cnt FROM stores').get().cnt;
  if (storeCount === 0) {
    const now = Date.now();
    const t = (minsAgo) => new Date(now - minsAgo * 60_000).toISOString();

    const insertStore = db.prepare(`
      INSERT INTO stores (id, store_name, shop_domain, installation_status, token_reference, token_preview, api_version, scopes, connected_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const primaryDomain = config.shopify.storeDomain;
    const primaryStatus = config.hasRealCredentials ? 'connected' : 'sandbox';
    const primaryPreview = config.hasRealCredentials ? maskToken(config.shopify.accessToken) : 'sandbox_demo_token';
    const primaryEnc = config.hasRealCredentials ? encryptToken(config.shopify.accessToken) : null;

    insertStore.run(
      'store_primary',
      config.hasRealCredentials ? 'Primary Dev Store' : 'Atelier Nord (Sandbox)',
      primaryDomain,
      primaryStatus,
      primaryEnc,
      primaryPreview,
      config.shopify.apiVersion,
      JSON.stringify(config.shopify.requiredScopes),
      t(4320)
    );

    insertStore.run(
      'store_flagship',
      'Kanso Home Goods (EU)',
      'kanso-home-eu.myshopify.com',
      'sandbox',
      null,
      'sandbox_demo_token',
      config.shopify.apiVersion,
      JSON.stringify(['read_products', 'read_inventory', 'read_discounts', 'read_themes']),
      t(2880)
    );

    insertStore.run(
      'store_outlet',
      'Solstice Archive Outlet',
      'solstice-outlet.myshopify.com',
      'sandbox',
      null,
      'sandbox_demo_token',
      config.shopify.apiVersion,
      JSON.stringify(['read_products', 'read_discounts']),
      t(1440)
    );

    const insertActivity = db.prepare(`
      INSERT INTO activities (
        id, store_id, source_event_id, category, resource_type, resource_id, resource_name,
        action, description, actor_id, actor_name, actor_type, source,
        changed_fields, previous_values, updated_values, attribution_note,
        event_timestamp_utc, received_at_utc, ingestion_delay_ms, is_late_or_out_of_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedEvents = [
      [
        'act_seed_1',
        'store_primary',
        'evt_wh_9001',
        'products',
        'Product',
        'gid://shopify/Product/8101001',
        'Merino Travel Crewneck',
        'updated',
        'Product updated via products/update webhook (price & inventory snapshot diffed)',
        null,
        'Unknown / not supplied by event source',
        'unknown',
        'shopify_webhook',
        JSON.stringify(['price', 'status']),
        JSON.stringify({ price: '115.00', status: 'DRAFT' }),
        JSON.stringify({ price: '128.00', status: 'ACTIVE' }),
        'Shopify resource webhooks (products/update) omit the human staff actor. Correlate with Shopify Events API (App/Staff attribution) where available.',
        t(185),
        t(184),
        1420,
        0,
      ],
      [
        'act_seed_2',
        'store_flagship',
        'evt_gql_9002',
        'collections',
        'Collection',
        'gid://shopify/Collection/4401009',
        'Winter Capsule 2026',
        'created',
        'Smart collection created with tag rule "season:winter-26"',
        'gid://shopify/StaffMember/7712',
        'Ananya Rao',
        'staff',
        'shopify_events_api',
        JSON.stringify(['title', 'ruleSet']),
        null,
        JSON.stringify({ title: 'Winter Capsule 2026', rule: 'tag == season:winter-26' }),
        'Before values are unavailable on resource creation events.',
        t(130),
        t(129),
        890,
        0,
      ],
      [
        'act_seed_3',
        'store_outlet',
        'evt_wh_9003',
        'discounts',
        'DiscountCodeNode',
        'gid://shopify/DiscountCodeNode/551901',
        'ARCHIVE20',
        'activated',
        'Percentage discount ARCHIVE20 (20% off) activated for checkout',
        'app_77102',
        'PromoScheduler Integration',
        'app',
        'shopify_webhook',
        JSON.stringify(['status', 'percentage']),
        JSON.stringify({ status: 'SCHEDULED' }),
        JSON.stringify({ status: 'ACTIVE', percentage: '20%' }),
        'Actor resolved from app integration context.',
        t(92),
        t(90),
        3120,
        0,
      ],
      [
        'act_seed_4',
        'store_primary',
        'evt_ci_9004',
        'themes',
        'ThemeDeployment',
        'theme_14029910',
        'Dawn Custom v4.12 (sections/multipurpose-listing.liquid)',
        'deployed',
        'GitHub Actions deployed commit 8c4e21b to main live theme',
        'github_actor_meera',
        'Meera Nair (Git CI/CD)',
        'ci_cd',
        'git_ci_cd',
        JSON.stringify(['commit', 'branch', 'filesChanged']),
        JSON.stringify({ commit: '5a11d0f', branch: 'main' }),
        JSON.stringify({
          commit: '8c4e21b',
          branch: 'main',
          filesChanged: ['sections/multipurpose-listing.liquid', 'assets/multipurpose-listing.js'],
        }),
        'Captured via CI/CD deployment webhook. Shopify Admin theme webhooks alone do not expose Git commit diffs.',
        t(45),
        t(44),
        620,
        0,
      ],
      [
        'act_seed_5',
        'store_flagship',
        'evt_wh_9005',
        'products',
        'Product',
        'gid://shopify/Product/8101044',
        'Stoneware Pour-Over Carafe',
        'updated',
        'Product title & vendor updated (delayed delivery caught via event_timestamp vs received_at)',
        null,
        'Unknown / not supplied by event source',
        'unknown',
        'shopify_webhook',
        JSON.stringify(['title']),
        null,
        JSON.stringify({ title: 'Stoneware Pour-Over Carafe (Matte)' }),
        'Previous snapshot unavailable for external store without prior snapshot; actor omitted by resource webhook.',
        t(22),
        t(14),
        480000,
        1,
      ],
    ];

    for (const row of seedEvents) {
      insertActivity.run(...row);
    }
  }

  const prodCount = db.prepare('SELECT COUNT(*) AS cnt FROM sandbox_products').get().cnt;
  if (prodCount === 0) {
    const nowIso = new Date().toISOString();
    const insertProduct = db.prepare(`
      INSERT INTO sandbox_products (id, title, description, vendor, product_type, status, tags, image_url, variants_json, updated_at_utc)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedProducts = [
      [
        'gid://shopify/Product/8101001',
        'Merino Travel Crewneck',
        'Fine-gauge 100% Australian merino wool sweater engineered for temperature regulation.',
        'Atelier Nord',
        'Apparel',
        'ACTIVE',
        JSON.stringify(['merino', 'bestseller', 'winter-26']),
        'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=800&q=80',
        JSON.stringify([
          {
            id: 'gid://shopify/ProductVariant/4101001',
            title: 'Charcoal / M',
            sku: 'AN-MER-CHR-M',
            price: '128.00',
            compareAtPrice: '155.00',
            inventoryItemId: 'gid://shopify/InventoryItem/5101001',
            inventoryQuantity: 42,
            locationId: config.shopify.defaultLocationId,
          },
        ]),
        nowIso,
      ],
      [
        'gid://shopify/Product/8101002',
        'Brushed Brass Desk Lamp',
        'Weighted anodized brass task lamp with warm 2700K dimmable LED diffuser.',
        'Kanso Lighting',
        'Lighting',
        'ACTIVE',
        JSON.stringify(['lighting', 'brass', 'studio']),
        'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
        JSON.stringify([
          {
            id: 'gid://shopify/ProductVariant/4101002',
            title: 'Warm Brass',
            sku: 'KL-BRS-01',
            price: '210.00',
            compareAtPrice: null,
            inventoryItemId: 'gid://shopify/InventoryItem/5101002',
            inventoryQuantity: 17,
            locationId: config.shopify.defaultLocationId,
          },
        ]),
        nowIso,
      ],
      [
        'gid://shopify/Product/8101003',
        'Stoneware Pour-Over Carafe',
        'Hand-thrown speckled stoneware dripper and thermal server.',
        'Kanso Ceramics',
        'Kitchen',
        'ACTIVE',
        JSON.stringify(['ceramics', 'coffee']),
        'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80',
        JSON.stringify([
          {
            id: 'gid://shopify/ProductVariant/4101003',
            title: 'Matte Sand / 600ml',
            sku: 'KC-CRF-600',
            price: '64.00',
            compareAtPrice: '78.00',
            inventoryItemId: 'gid://shopify/InventoryItem/5101003',
            inventoryQuantity: 29,
            locationId: config.shopify.defaultLocationId,
          },
        ]),
        nowIso,
      ],
      [
        'gid://shopify/Product/8101004',
        'Full-Grain Leather Folio',
        'Vegetable-tanned leather sleeve sized for 14-inch laptops and field notebooks.',
        'Solstice Goods',
        'Accessories',
        'DRAFT',
        JSON.stringify(['leather', 'new-arrival']),
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80',
        JSON.stringify([
          {
            id: 'gid://shopify/ProductVariant/4101004',
            title: 'Cognac / 14"',
            sku: 'SG-FOL-14',
            price: '145.00',
            compareAtPrice: null,
            inventoryItemId: 'gid://shopify/InventoryItem/5101004',
            inventoryQuantity: 9,
            locationId: config.shopify.defaultLocationId,
          },
        ]),
        nowIso,
      ],
      [
        'gid://shopify/Product/8101005',
        'Organic Linen Overshirt',
        'Garment-washed European flax overshirt with corozo nut buttons.',
        'Atelier Nord',
        'Apparel',
        'ACTIVE',
        JSON.stringify(['linen', 'limited']),
        'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=800&q=80',
        JSON.stringify([
          {
            id: 'gid://shopify/ProductVariant/4101005',
            title: 'Oatmeal / L',
            sku: 'AN-LIN-OAT-L',
            price: '112.00',
            compareAtPrice: '135.00',
            inventoryItemId: 'gid://shopify/InventoryItem/5101005',
            inventoryQuantity: 0,
            locationId: config.shopify.defaultLocationId,
          },
        ]),
        nowIso,
      ],
      [
        'gid://shopify/Product/8101006',
        'Cedar & Vetiver Room Mist',
        'Small-batch botanical room spray distilled with Atlas cedarwood and Haitian vetiver.',
        'Solstice Goods',
        'Home Fragrance',
        'ARCHIVED',
        JSON.stringify(['fragrance', 'archive']),
        'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
        JSON.stringify([
          {
            id: 'gid://shopify/ProductVariant/4101006',
            title: '100ml Amber Glass',
            sku: 'SG-MST-100',
            price: '38.00',
            compareAtPrice: null,
            inventoryItemId: 'gid://shopify/InventoryItem/5101006',
            inventoryQuantity: 6,
            locationId: config.shopify.defaultLocationId,
          },
        ]),
        nowIso,
      ],
    ];

    for (const p of seedProducts) {
      insertProduct.run(...p);
    }
  }
}
