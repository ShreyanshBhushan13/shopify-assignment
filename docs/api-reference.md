# API Reference (Shopify Admin API `2025-01`)

## Required Shopify Scopes
`read_products`, `write_products`, `read_inventory`, `write_inventory`, `read_locations`, `read_discounts`, `read_themes`, `read_content`

## Part 2 — Product Management Endpoints

| Method & Path | Description | Query / Body Parameters |
| :--- | :--- | :--- |
| `GET /api/products` | Cursor-paginated product list via GraphQL (with 15s TTL read cache) | `limit` (1–50), `after` (cursor), `status` (`ACTIVE`/`DRAFT`/`ARCHIVED`), `search` |
| `POST /api/products` | Creates product (`productCreate`), updates variant price (`productVariantsBulkUpdate`), sets stock (`inventorySetQuantities`) | `title` (required), `description`, `vendor`, `productType`, `status`, `tags`, `price`, `compareAtPrice`, `inventoryQuantity`, `locationId` |
| `POST /api/products/bulk` | Bulk updates `status`, `price`, or `inventoryQuantity` across up to 25 product IDs | `ids` (array, required), optional `status`, `price`, `inventoryQuantity` |
| `PUT /api/products/:id` | Updates product fields, variant pricing, and inventory via InventoryItem + Location | Same fields as `POST`, plus optional `variantId` |
| `POST /api/webhooks/products-update` | Raw-body HMAC-verified webhook handler with idempotency | Header: `X-Shopify-Hmac-Sha256`, `X-Shopify-Webhook-Id`, `X-Shopify-Shop-Domain` |

## Part 3 — Multi-Store & Master Audit Log Endpoints

| Method & Path | Description |
| :--- | :--- |
| `GET /api/stores` | Lists registered stores (never returns raw tokens; only `tokenPreview`) |
| `POST /api/stores/connect` | Registers a store (`storeName`, `shopDomain`, optional `accessToken` encrypted with AES-256-GCM) |
| `POST /api/webhooks/shopify` | Unified multi-store, multi-topic Shopify webhook ingestion |
| `POST /api/webhooks/theme-deploy` | Git/CI deployment webhook (`X-Deploy-Signature` HMAC verified) |
| `POST /api/webhooks/simulate` | Signs & routes a test payload through the real HMAC + idempotency pipeline |
| `GET /api/webhooks/deliveries` | Lists recent webhook deliveries, verification status, retries, and `dead_letter` failures |
| `POST /api/webhooks/deliveries/:id/retry` | Increments retry counter / inspects a failed or dead-lettered webhook delivery |
| `GET /api/activities` | Filterable, paginated audit feed (`X-Tenant-Scope` enforced) |
| `GET /api/activities/:id` | Single activity record with full before/after values and attribution note (`X-Tenant-Scope` enforced) |
| `GET /api/activities/summary` | KPI totals by category, actor type, and delivery status |
| `GET /api/activities/alerts` | Lists triggered Slack & Email high-risk alerts (`X-Tenant-Scope` enforced) |
| `GET /api/activities/export` | Downloads filtered activities as RFC-4180 CSV with IST timestamps |
| `GET /api/activities/stream` | Server-Sent Events (SSE) stream pushing verified events in real time |
| `POST /api/activities/retention/purge` | Deletes activity records older than `retentionDays` (Global Admin scope only) |

---

## API Version-Specific Decisions (`2025-01`)

1. **Separated Product, Variant & Inventory Mutations:** In Shopify Admin GraphQL `2025-01`, `productCreate` / `productUpdate` accept `ProductCreateInput` / `ProductUpdateInput` (`descriptionHtml`, `vendor`, `productType`, `status`, `tags`), while variant pricing (`price`, `compareAtPrice`) is updated via `productVariantsBulkUpdate` instead of deprecated `productVariantUpdate`.
2. **Inventory via `InventoryItem` + `Location`:** Stock levels cannot be mutated directly on a product or variant field. Our service resolves `variant.inventoryItem.id`, ensures tracking via `inventoryItemUpdate`, resolves an active `Location` GID (`LOCATIONS_QUERY` or `SHOPIFY_DEFAULT_LOCATION_ID`), and sets `available` stock with `inventorySetQuantities`.
3. **Throttling & Retries:** `shopifyClient.js` detects both HTTP `429` (`Retry-After`) and GraphQL `extensions.code === "THROTTLED"` responses, applying exponential backoff across up to 3 attempts.
4. **Sample Event Payloads:** See [sample-payloads.md](./sample-payloads.md) for redacted webhook and GraphQL payloads.
