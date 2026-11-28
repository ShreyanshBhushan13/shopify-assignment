-- =============================================================================
-- Centralized Shopify Store Activity & Audit Log Schema (SQLite / PostgreSQL portable)
-- All timestamps are persisted in UTC ISO-8601 and converted to Asia/Kolkata (IST) on read.
-- =============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  store_name TEXT NOT NULL,
  shop_domain TEXT NOT NULL UNIQUE,
  installation_status TEXT NOT NULL DEFAULT 'connected', -- connected | sandbox | disconnected
  token_reference TEXT,                                  -- AES-256-GCM encrypted token or reference ID
  token_preview TEXT,                                    -- Masked preview only (never raw secret)
  webhook_secret_ref TEXT,
  api_version TEXT NOT NULL DEFAULT '2025-01',
  scopes TEXT NOT NULL DEFAULT '[]',
  connected_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  source_event_id TEXT,
  category TEXT NOT NULL,                                -- products | collections | discounts | themes | pages | blogs | apps | settings
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  resource_name TEXT NOT NULL,
  action TEXT NOT NULL,                                  -- created | updated | deleted | published | deployed | activated
  description TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT NOT NULL,                              -- Explicit 'Unknown / not supplied by event source' when missing
  actor_type TEXT NOT NULL,                              -- staff | collaborator | app | api | ci_cd | unknown
  source TEXT NOT NULL,                                  -- shopify_webhook | shopify_events_api | admin_graphql_api | git_ci_cd | simulated
  changed_fields TEXT NOT NULL DEFAULT '[]',             -- JSON array of changed field keys
  previous_values TEXT,                                  -- JSON object or NULL if unavailable
  updated_values TEXT,                                   -- JSON object or NULL if unavailable
  attribution_note TEXT,                                 -- Explains gaps when actor or before/after is unavailable
  event_timestamp_utc TEXT NOT NULL,
  received_at_utc TEXT NOT NULL,
  ingestion_delay_ms INTEGER NOT NULL DEFAULT 0,
  is_late_or_out_of_order INTEGER NOT NULL DEFAULT 0,
  outside_deployment_window INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_activities_store_time ON activities(store_id, event_timestamp_utc DESC);
CREATE INDEX IF NOT EXISTS idx_activities_category ON activities(category, action);
CREATE INDEX IF NOT EXISTS idx_activities_actor_type ON activities(actor_type);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  store_id TEXT,
  shop_domain TEXT NOT NULL,
  topic TEXT NOT NULL,
  delivery_id TEXT NOT NULL UNIQUE,                      -- Idempotency key (X-Shopify-Webhook-Id or computed hash)
  hmac_verified INTEGER NOT NULL DEFAULT 0,
  processing_status TEXT NOT NULL,                       -- queued | processed | duplicate | failed | dead_letter
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT,
  payload_digest TEXT,
  raw_payload TEXT,
  received_at_utc TEXT NOT NULL,
  FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS product_snapshots (
  resource_key TEXT PRIMARY KEY,                         -- "<shop_domain>:product:<id>"
  snapshot_json TEXT NOT NULL,
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sandbox_products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  vendor TEXT NOT NULL DEFAULT '',
  product_type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE',                 -- ACTIVE | DRAFT | ARCHIVED
  tags TEXT NOT NULL DEFAULT '[]',
  image_url TEXT DEFAULT '',
  variants_json TEXT NOT NULL DEFAULT '[]',
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_alerts (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  severity TEXT NOT NULL,                                -- critical | high | medium
  rule_matched TEXT NOT NULL,
  channel TEXT NOT NULL,                                 -- slack | email
  recipient TEXT NOT NULL,
  delivery_status TEXT NOT NULL,                         -- sent | simulated_local | failed
  payload_json TEXT NOT NULL,
  created_at_utc TEXT NOT NULL,
  FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE CASCADE,
  FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
);
