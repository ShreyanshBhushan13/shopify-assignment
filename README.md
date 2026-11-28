# Shopify Technical Assignment — Complete 3-Part Solution

A complete, three-part Shopify engineering project covering a **reusable storefront section** (Part 1), a **Shopify Admin GraphQL backend API** (Part 2), and a **Centralized Multi-Store Audit Log System** (Part 3).

---

## Plain-English Overview (What This Project Does)

If you are reviewing this project without a technical background, here is what each part does in everyday terms:

1. **Part 1 — Reusable Storefront Shelf (`part1-theme/`):**
   Think of this like a customizable **horizontal product/content carousel** you can drop anywhere on a Shopify store (homepage, product page, blog, etc.). Store owners can switch what it displays—**Products**, **Collections**, **Blog Articles**, or **Pages**—change colors, columns, spacing, and arrows right from Shopify's visual editor, and shoppers can swipe smoothly on mobile or desktop.
2. **Part 2 — Product & Inventory Manager API (`backend/`):**
   A secure Node.js backend service that talks directly to Shopify to **read, create, and update products, prices, and warehouse stock levels**, and listens for real-time Shopify notifications ("webhooks") whenever a product changes. It also includes an easy-to-use **Products & GraphQL** tab in the web app.
3. **Part 3 — Multi-Store Activity & Audit Log Dashboard (`backend/` + `public/`):**
   Think of this like a **centralized security & activity feed** for teams managing multiple Shopify stores. Whenever a product, collection, discount, or theme deployment happens on *any* connected store, this system verifies the event is authentic, records **what changed**, **who did it** (or honestly flags it as *"Unknown"* if Shopify didn't send a user name), converts the time to **Indian Standard Time (IST)**, shows **before vs. after** values, and lets admins filter, alert, and export reports to CSV.

---

## Demo Recording & Screenshots

- **Walkthrough Video:** [Watch `Shopify-Assessment.mp4`](./demo/Shopify-Assessment.mp4) *(end-to-end live demo across Parts 1, 2, and 3 connected to `store-uzjqcvcb.myshopify.com`)*

### Part 1 — Reusable Storefront Section
| Desktop Slider & Live Products | Tablet Responsive Preview |
| :---: | :---: |
| ![Part 1 Desktop Slider](./demo/screenshots/part1-storefront-products-desktop.jpg) | ![Part 1 Tablet Preview](./demo/screenshots/part1-storefront-tablet-responsive.png) |

### Part 2 — Shopify Admin GraphQL Product & Inventory Management
| Live Store Catalog & Stock | Status Filtering (`DRAFT` / `ARCHIVED` / `ACTIVE`) |
| :---: | :---: |
| ![Part 2 Live Products](./demo/screenshots/part2-products-after-update.png) | ![Part 2 Status Filters](./demo/screenshots/part2-products-filter-archived.png) |

### Part 3 — Centralized Multi-Store Audit Logs (IST) & Architecture
| Multi-Store Audit Feed (IST & Off-Hours) | Field-Level Before/After Diff Modal |
| :---: | :---: |
| ![Part 3 Audit Logs Dashboard](./demo/screenshots/part3-audit-logs-dashboard.png) | ![Part 3 Field-Level Diff Modal](./demo/screenshots/part3-audit-event-diff-modal.jpg) |

| Event-Driven Architecture Flow | Coverage Matrix & Walkthrough Decisions |
| :---: | :---: |
| ![Part 3 Architecture Diagram](./demo/screenshots/part3-architecture-diagram.png) | ![Part 3 Limitations & Walkthrough](./demo/screenshots/part3-limitations-and-walkthrough.jpg) |

<details>
<summary>View additional screenshots (View All modal, Theme Editor toggles, status filters &amp; off-hours log view)</summary>

| Screenshot | Description |
| :---: | :--- |
| ![Part 1 View All Modal](./demo/screenshots/part1-storefront-view-all-modal.png) | **Part 1 — View All Modal:** Lists all 11 active store products synced from Shopify |
| ![Part 1 Featured Badge](./demo/screenshots/part1-storefront-featured-badge.png) | **Part 1 — Metafield Badge:** Product card displaying the `FEATURED` badge |
| ![Part 1 Theme Editor Toggles](./demo/screenshots/part1-storefront-theme-toggles.png) | **Part 1 — Theme Controls:** Slider, arrows, View All, metafield badges & multi-instance toggles |
| ![Part 2 Before Update](./demo/screenshots/part2-products-all-live.png) | **Part 2 — Before Update:** Product `Sanskar` (`30 in stock`) before live GraphQL update |
| ![Part 2 Active Filter](./demo/screenshots/part2-products-filter-active.png) | **Part 2 — Active Filter:** Filtered view showing `ACTIVE` products |
| ![Part 2 Draft Filter](./demo/screenshots/part2-products-filter-draft.png) | **Part 2 — Draft Filter:** Filtered view showing `DRAFT` products |
| ![Part 3 Off-Hours Flag](./demo/screenshots/part3-audit-logs-off-hours.jpg) | **Part 3 — Off-Hours Flag:** Audit rows showing `Off-Hours` badge and IST timestamps |

</details>

---

## Project Structure (Where Everything Lives)

| Folder / File | Purpose |
| :--- | :--- |
| [`demo/`](./demo/Shopify-Assessment.mp4) | Screen recording (`Shopify-Assessment.mp4`) and screenshots (`demo/screenshots/`) of the live app |
| [`part1-theme/`](./part1-theme/README-PART1.md) | Reusable Shopify OS 2.0 Liquid section, card snippet, scoped CSS, vanilla JS slider, and example JSON template |
| [`backend/`](./backend/server.js) | Node.js + Express backend, Shopify Admin GraphQL (`2025-01`) client, SQLite database, webhook security & audit engine |
| [`public/`](./public/index.html) | 4-tab web workbench (**Storefront Studio**, **Products & GraphQL**, **Master Audit Logs**, **Architecture & Walkthrough**) |
| [`docs/architecture.md`](./docs/architecture.md) | Part 3 architecture diagram, implemented vs. proposed matrix, DB justification, and walkthrough Q&A |
| [`docs/api-reference.md`](./docs/api-reference.md) | Complete REST API endpoint reference, required scopes, and `2025-01` API version decisions |
| [`docs/sample-payloads.md`](./docs/sample-payloads.md) | Redacted sample Shopify webhook, normalized audit record, CI/CD deploy, and GraphQL payloads |
| [`postman/shopify-assignment.postman_collection.json`](./postman/shopify-assignment.postman_collection.json) | Ready-to-import Postman collection for testing Parts 2 & 3 |
| [`tests/api.test.js`](./tests/api.test.js) | Automated integration test suite (7 tests covering APIs, HMAC, idempotency, caching, tenant scope & CSV) |
| [`.env.example`](./.env.example) | Safe environment variable template with placeholders only (no real secrets) |

---

## Quick Start (Runs Immediately)

### Prerequisites
- **Node.js 22.13+** (uses Node's built-in `node:sqlite` module and `node --test` runner).

### 1. Install & Start
```bash
npm install
npm start
```
Open **http://localhost:3000** in your browser.

> **Port already in use?** Run on another port (e.g. `3001`):
> - **Windows PowerShell:** `$env:PORT=3001; npm start`
> - **macOS / Linux / Git Bash:** `PORT=3001 npm start`
> *(Development auto-reload mode is also available via `npm run dev`.)*

### 2. What Runs Out of the Box (`APP_MODE`)
One command (`npm start`) launches **both** the backend APIs and the web interface:
- **`auto` (default):** Connects to your live Shopify Development Store automatically if real `SHOPIFY_STORE_DOMAIN` and `SHOPIFY_ADMIN_ACCESS_TOKEN` values are set in `.env`. Otherwise it automatically runs in **Sandbox Demo Mode** using local SQLite (`backend/db/master_logs.sqlite`) so all 4 UI tabs and all automated tests work immediately without credentials.
- **`live`:** Enforces live Shopify Admin GraphQL API (`2025-01`) calls.
- **`sandbox`:** Forces local SQLite simulation.

### 3. Web App Tabs Overview
1. **Part 1 — Storefront Studio:** Interactive preview of the reusable listing section across Desktop, Tablet, and Mobile viewports for all 4 content types.
2. **Part 2 — Products & GraphQL:** Create, search, filter, bulk-edit, and update live Shopify products, variant prices, and inventory quantities.
3. **Part 3 — Master Audit Logs:** Multi-store activity feed in **IST**, with filters, field-level Before/After diff modal, real-time **SSE** updates, **Simulate Event** modal, **Alerts**, **Deliveries & DLQ**, **Connect Store**, **Tenant Scope** switcher, and **CSV Export**.
4. **Architecture & Docs:** Visual multi-store flow diagram, platform limitations matrix, and walkthrough Q&A.

---

## Connecting a Live Shopify Development Store

1. Copy `.env.example` to `.env` *(never commit `.env` to Git)*:
   ```bash
   cp .env.example .env
   ```
2. Fill in your Shopify Development Store values in `.env`:
   - `SHOPIFY_STORE_DOMAIN=your-dev-store.myshopify.com`
   - `SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_...`
   - `SHOPIFY_WEBHOOK_SECRET=...`
   - `SHOPIFY_API_VERSION=2025-01`
   - Optional: `SHOPIFY_DEFAULT_LOCATION_ID=gid://shopify/Location/...` (auto-discovered if omitted)
   - Replace `TOKEN_ENCRYPTION_KEY` and `THEME_DEPLOY_WEBHOOK_SECRET` with strong local secrets.

3. **Required Shopify Admin API Scopes (Least-Privilege):**
   - `read_products`, `write_products` — Read, create, and update products and variant pricing.
   - `read_inventory`, `write_inventory` — Activate inventory items and set stock quantities (`inventoryActivate`, `inventorySetQuantities`).
   - `read_locations` — Discover active store locations for inventory updates.
   - `read_discounts` — Support discount audit event tracking.
   - `read_themes` — Support theme metadata/event tracking.
   - `read_content` — Support page/blog content readiness.

4. **Installing Part 1 in Your Shopify Theme:**
   Upload the files in `part1-theme/` (`sections/multipurpose-listing.liquid`, `snippets/multipurpose-listing-card.liquid`, `assets/multipurpose-listing.css`, `assets/multipurpose-listing.js`) into your Shopify theme (or run `shopify theme dev`), then create `custom.highlight_badge` (Product) and `custom.collection_tag` (Collection) in **Shopify Admin → Settings → Custom data**. Full setup notes are in [`part1-theme/README-PART1.md`](./part1-theme/README-PART1.md).

5. **Receiving Live Webhooks Locally (Parts 2 & 3):**
   Expose your running port (e.g. `3000` or `3001`) with a tunnel:
   ```bash
   cloudflared tunnel --url http://localhost:3001
   # or: ngrok http 3001
   ```
   Register webhooks in **Shopify Admin → Settings → Notifications → Webhooks** (JSON format):
   - `products/update` → `https://<your-tunnel-url>/api/webhooks/products-update`
   - `collections/create`, `collections/update`, `discounts/create`, `discounts/update` → `https://<your-tunnel-url>/api/webhooks/shopify`

---

## Detailed Summary of What Was Built

### Part 1 — Shopify Theme Development (`part1-theme/`)
- **Reusable Section (`multipurpose-listing.liquid`) & Card Snippet (`multipurpose-listing-card.liquid`):**
  - Supports **Products** (image, title, price, compare-at price, Sold Out badge, product link), **Collections** (image, title, description, link), **Blog articles** (featured image, title, published date, excerpt, link), and **Pages** (title, `custom.featured_image` metafield or block image override, excerpt, link).
  - Merchant settings for heading, subheading, max items, desktop columns (2–6), mobile cards per view (`1`, `1.25`, `1.5`, `2`), card spacing, background/text color, CTA text/URL, and toggles for slider, arrows, View All, and metafield badges.
- **Responsive & Accessible Vanilla JS (`multipurpose-listing.js`) + Scoped CSS (`multipurpose-listing.css`):**
  - Implemented as a `<multipurpose-listing>` Custom Element so multiple section instances on the same page work independently with zero global selectors.
  - Uses CSS scroll-snap + `overflow-x: clip` (no page-level horizontal overflow), keyboard arrow navigation, disabled arrow states at start/end, `loading="lazy"`, and responsive `image_url` / `image_tag` widths.
- **Known Limitation:** Shopify schemas do not provide a native `page_list` setting type, so Pages are configured via repeatable `page_item` blocks.

### Part 2 — Backend Product & Inventory API (`backend/`)
- **Endpoints:**
  - `GET /api/products` — Cursor-paginated (`after`, `pageInfo.endCursor`), status-filtered (`ACTIVE`, `DRAFT`, `ARCHIVED`), searchable product listing with a 15-second TTL read cache.
  - `POST /api/products` — Creates product (`productCreate`), sets variant price/tracking (`productVariantsBulkUpdate`), activates at location (`inventoryActivate`), and sets available stock (`inventorySetQuantities`).
  - `PUT /api/products/:id` — Updates product fields (`productUpdate`), variant pricing (`productVariantsBulkUpdate`), tracking (`inventoryItemUpdate`), and location stock (`inventoryActivate` + `inventorySetQuantities`), and records before/after audit diffs.
  - `POST /api/products/bulk` — Bulk updates `status`, `price`, or `inventoryQuantity` across up to 25 product IDs.
  - `POST /api/webhooks/products-update` — Mounted with `express.raw()` *before* `express.json()` so `X-Shopify-Hmac-Sha256` is verified against exact raw request bytes via `crypto.timingSafeEqual`, with `UNIQUE` `delivery_id` idempotency.
- **API Version (`2025-01`) Decisions:**
  - Shopify separates Product, Variant, and Inventory operations: you cannot safely update stock on `productUpdate`. Our service resolves `inventoryItem.id` and `Location` GID, ensures `tracked: true`, activates the inventory item at the location if not yet stocked (`inventoryActivate`), and sets `available` stock via `inventorySetQuantities`.
  - `shopifyClient.js` handles HTTP `429` (`Retry-After`), `5xx`, network errors, and GraphQL `THROTTLED` responses with exponential backoff (up to 3 attempts).

### Part 3 — Centralized Multi-Store Audit Logs (`backend/` + `public/`)
- **Architecture Flow:**
  ```
  Connected Shopify Stores (Webhooks + Events API) ──┐
  Git / CI-CD Deploy Hooks (/api/webhooks/theme-deploy) ┼─▶ Ingestion (Raw-Body HMAC + Idempotency)
                                                     ┘       │
                                                             ▼
  Dashboard + SSE + CSV Export (IST) ◀── SQLite / PostgreSQL (UTC) ◀── Normalizer + Snapshot Diff + Alerts
  ```
- **Implemented vs. Proposed Categories:**
  - **Implemented in MVP:** Products, Collections, Discounts, and Themes & Git/CI deployments (`/api/webhooks/theme-deploy` tracks commit, previous commit, branch, author, and changed files separately from Shopify Admin theme events).
  - **Proposed for Production Expansion:** Pages, Blogs, Navigation, Store Settings, and Staff/Access (limited webhook coverage across standard Shopify plans; supplemented via Shopify `Events` API or Shopify Plus Audit Logs).
- **Audit Accuracy & Platform Limitations:**
  - **Actor Attribution:** Standard Shopify resource webhooks omit staff `user_id`. Rather than guessing or defaulting to the store owner, missing actors are recorded explicitly as `"Unknown / not supplied by event source"` (`actorType: "unknown"`), with async `SHOP_EVENTS_QUERY` enrichment wired for stores with Admin API tokens.
  - **Before/After Values:** Shopify webhooks only send current state. The MVP keeps `product_snapshots` to compute field-level diffs where prior state is known, and honestly reports unavailable before-values when unseen or deleted.
  - **Timezones & Delay Detection:** All timestamps are stored as canonical UTC ISO-8601 (`event_timestamp_utc`, `received_at_utc`) and converted to **Asia/Kolkata (IST)** on read and CSV export. Events delayed > 60s or arriving out of order are flagged (`isLateOrOutOfOrder`); changes outside 09:00–21:00 IST are flagged (`outsideDeploymentWindow`).
  - **Security, Reliability & Bonus Features:** AES-256-GCM encrypted store tokens (`token_reference`, never exposed in responses/logs), `X-Tenant-Scope` store isolation (`403` on cross-store access), `dead_letter` webhook logging & retry tracking, retention purge (`POST /api/activities/retention/purge`), high-risk Slack/Email alert evaluation (`alertService.js`), real-time **SSE** (`/api/activities/stream`), and RFC-4180 **CSV export** (`/api/activities/export`).
- **Walkthrough Q&A & Scaling Roadmap:** Full answers to all 7 walkthrough questions (onboarding/disconnecting stores, HMAC/idempotency, out-of-order events, unknown actors, Git/CI vs. Admin theme edits, BullMQ/SQS + PostgreSQL partitioning scaling, and retention/access control) are documented in [`docs/architecture.md`](./docs/architecture.md).

---

## Testing & Verification

### 1. Automated Test Suite
```bash
npm test
```
Runs `node --test tests/api.test.js` against an isolated temporary SQLite database in sandbox mode (all 7 integration tests verify `/api/health`, cursor pagination & filtering, product creation + inventory + audit log, product update + before/after diff, HMAC rejection & webhook idempotency, multi-store onboarding + CI/CD deploy webhook + CSV export, read caching, bulk updates, DLQ logging, tenant isolation, off-hours flagging, and retention purge).

### 2. Postman Collection
Import [`postman/shopify-assignment.postman_collection.json`](./postman/shopify-assignment.postman_collection.json) into Postman. Its `baseUrl` collection variable is pre-configured for `http://localhost:3001` (change to `http://localhost:3000` if running on the default port).

### 3. Built-In Event Simulator (UI)
In the **Part 3 — Master Audit Logs** tab, click **Simulate Event** to send HMAC-signed test events (unknown actor product update, staff collection create, app discount activation, Git/CI theme deploy, delayed out-of-order event, off-hours change, and duplicate delivery test) through the real verification and deduplication pipeline.

---

## Additional Documentation
- [`part1-theme/README-PART1.md`](./part1-theme/README-PART1.md) — Part 1 metafields, dynamic sources, JSON templates, image optimization & limitations.
- [`docs/architecture.md`](./docs/architecture.md) — Part 3 architecture diagram, coverage matrix, database justification & 7 walkthrough Q&As.
- [`docs/api-reference.md`](./docs/api-reference.md) — Endpoint reference, scopes & API `2025-01` notes.
- [`docs/sample-payloads.md`](./docs/sample-payloads.md) — Redacted sample webhook and GraphQL payloads.
