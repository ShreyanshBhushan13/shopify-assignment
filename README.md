# Shopify Technical Assignment — Complete 3-Part Solution

A full-stack Shopify engineering solution covering:
1. **Part 1 (`part1-theme/`)**: Reusable Shopify OS 2.0 Liquid listing section + snippet + scoped CSS + multi-instance vanilla JS controller, plus an interactive **Storefront Section Studio** inside the web app.
2. **Part 2 (`backend/` + Part 2 UI)**: Node.js / Express backend integrating with **Shopify Admin GraphQL API (`2025-01`)** for product CRUD, variant pricing, inventory/location management (`inventorySetQuantities`), cursor pagination, throttling retries, and HMAC-verified idempotent webhooks.
3. **Part 3 (`backend/` + Part 3 UI)**: Centralized Multi-Store Master Logs MVP with UTC storage, **Asia/Kolkata (IST)** display, explicit `'Unknown / not supplied by event source'` actor attribution, snapshot-based before/after diffing, live **Server-Sent Events (SSE)**, CSV export, and a **Git/CI theme deployment** event source.

---

## Quick Start (Runs Immediately)

```bash
npm install
npm start
```

Open **http://localhost:3000** in your browser.

### Operating Modes (`APP_MODE`)
* **`auto` (default):** Automatically connects to your live Shopify Development Store if valid `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_ADMIN_ACCESS_TOKEN` are set in `.env`. Otherwise runs in **Sandbox Demo Mode** backed by local SQLite (`backend/db/master_logs.sqlite`) so the entire frontend and API test suite work immediately out of the box.
* **`live`:** Enforces live Shopify Admin GraphQL calls.
* **`sandbox`:** Forces local SQLite simulation.

---

## Connecting a Live Shopify Development Store

1. Copy `.env.example` to `.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
2. Set your Shopify Dev Store domain, Admin API access token, and Webhook Signing Secret in `.env`:
   - **API Version:** `2025-01`
   - **Required Scopes:** `read_products`, `write_products`, `read_inventory`, `write_inventory`, `read_locations`, `read_discounts`, `read_themes`, `read_content`
3. For **Part 1 (Theme)**: Copy `part1-theme/sections/multipurpose-listing.liquid`, `part1-theme/snippets/multipurpose-listing-card.liquid`, and `part1-theme/assets/multipurpose-listing.{css,js}` into your Shopify theme (or preview with `shopify theme dev`). See [`part1-theme/README-PART1.md`](./part1-theme/README-PART1.md) for metafield definitions.
4. For **Live Webhooks (Parts 2 & 3)**: Expose port `3000` with a tunnel (`ngrok http 3000` or `cloudflared tunnel --url http://localhost:3000`) and point Shopify webhooks (`products/update`, `collections/create`, `collections/update`, `discounts/create`, `discounts/update`) to:
   - `https://<your-tunnel>/api/webhooks/products-update`
   - `https://<your-tunnel>/api/webhooks/shopify`

---

## Running Automated Tests

```bash
npm test
```

---

## Assumptions, Known Limitations & API Version Decisions (`2025-01`)
* **API Version (`2025-01`):** Product creation/updates (`productCreate`, `productUpdate`), variant pricing (`productVariantsBulkUpdate`), and inventory levels (`inventorySetQuantities` using `inventoryItemId` + `locationId`) are implemented as separate GraphQL operations rather than deprecated product-level stock fields.
* **Read Caching & Bulk Ops:** `GET /api/products` uses a 15-second TTL in-memory cache invalidated on `POST /api/products`, `PUT /api/products/:id`, `POST /api/products/bulk`, and `products/update` webhooks.
* **Actor Attribution:** Standard Shopify resource webhooks do not identify the human staff user. Missing actors are explicitly labeled `"Unknown / not supplied by event source"` rather than guessing, with `SHOP_EVENTS_QUERY` wired for async enrichment in live mode.
* **Tenant Isolation & Retention:** `X-Tenant-Scope` restricts `/api/activities*` queries to an authorized `store_id` (`403` on cross-store access), and `POST /api/activities/retention/purge` enforces retention windows.
* **Theme vs. Git/CI:** Shopify Admin theme events do not expose Git commit diffs; `/api/webhooks/theme-deploy` tracks CI/CD deployments separately.
* **MVP Persistence & Queue:** SQLite stores UTC timestamps and dead-letter delivery records (`webhook_deliveries`) locally; production scaling swaps in BullMQ/SQS workers and PostgreSQL.

## Documentation & Test Artifacts
* [`part1-theme/README-PART1.md`](./part1-theme/README-PART1.md) — Part 1 metafields, dynamic sources, JSON templates, image optimization & limitations.
* [`docs/architecture.md`](./docs/architecture.md) — Part 3 architecture diagram, coverage matrix, and walkthrough Q&A.
* [`docs/api-reference.md`](./docs/api-reference.md) — Endpoint reference, scopes, and API version notes.
* [`docs/sample-payloads.md`](./docs/sample-payloads.md) — Redacted sample webhook and GraphQL payloads.
* [`postman/shopify-assignment.postman_collection.json`](./postman/shopify-assignment.postman_collection.json) — Ready-to-import Postman collection.
