# Centralized Master Logs — Architecture & Limitations Walkthrough

## 1. High-Level Multi-Store Architecture

```mermaid
flowchart LR
  S1["Shopify Store A"] -->|"Webhooks (HMAC)"| ING["Ingestion Gateway (Raw Body Check)"]
  S2["Shopify Store B"] -->|"Webhooks (HMAC)"| ING
  CI["GitHub Actions / CI"] -->|"Deploy Webhook"| ING
  ING -->|"Idempotency Gate"| Q["Queue / Worker (BullMQ / SQS in Prod)"]
  Q -->|"Normalize + Snapshot Diff + Actor Resolve"| DB[("PostgreSQL / SQLite (UTC)")]
  DB -->|"IST Formatting + Filters + CSV"| UI["Master Dashboard + SSE Stream"]
```

### Layer Responsibilities
1. **Connected Shopify Stores (`stores`)**: Each shop is onboarded independently; tokens are AES-256-GCM encrypted in `token_reference` and never exposed to logs or the frontend (`token_preview` only).
2. **Event Ingestion (`/api/webhooks/*`)**: Mounted with `express.raw({ type: 'application/json' })` before JSON parsing so `X-Shopify-Hmac-Sha256` is verified against exact bytes via `crypto.timingSafeEqual`.
3. **Deduplication (`webhook_deliveries`)**: Tracks `X-Shopify-Webhook-Id` (or SHA-256 payload digest) with a `UNIQUE` constraint on `delivery_id` so retries return `200 OK` without duplicating `activities`.
4. **Queue & Dead-Letter Handling (Production Roadmap)**: In this MVP, ingestion normalizes synchronously into SQLite after signature verification. In production, the ingestion endpoint responds `200` immediately after enqueueing onto Redis/BullMQ or AWS SQS; worker consumers perform enrichment (e.g., querying Shopify `Events` API), retry transient failures with exponential backoff, and route poison payloads to a dead-letter queue (DLQ).
5. **Time Handling**: All timestamps are stored as canonical UTC ISO-8601 (`event_timestamp_utc`, `received_at_utc`) and converted to **Asia/Kolkata (IST)** on read and CSV export. Differences > 60s or timestamps earlier than the newest stored event for a resource set `is_late_or_out_of_order = 1`.

---

## 2. Activity Categories: Implemented vs. Proposed (Section 3.2 & 3.10)

| Category | MVP Status | Production Extension & Platform Notes |
| :--- | :--- | :--- |
| **Products** | Implemented | `products/update` webhook + Part 2 API instrumentation + snapshot before/after diffing. |
| **Collections** | Implemented | `collections/create`, `collections/update` webhooks normalized into `activities`. |
| **Discounts** | Implemented | `discounts/create`, `discounts/activate`, `discounts/update` webhooks. |
| **Themes & Git/CI** | Implemented | Separate `/api/webhooks/theme-deploy` endpoint for commit/branch/author/filesChanged vs Shopify Admin theme events. |
| **Pages & Blogs** | Proposed | Requires `read_content` + polling Shopify Admin `events` / resource timestamps where webhooks are unavailable. |
| **Staff, Navigation, Settings** | Proposed | Shopify does not emit granular staff/setting webhooks on all plans; supplement with Shopify Events API / Plus Audit Logs where permitted. |

---

## 3. Honest Actor Attribution & Before/After Limits (Section 3.5 & 3.10)
- **Why `"Unknown / not supplied by event source"` exists:** Standard Shopify resource webhooks (`products/update`, `collections/update`) intentionally omit `user_id` or staff email. Assuming the store owner made every edit creates false audit trails. When actor metadata is absent, our system stores `actor_type = 'unknown'` and `actor_name = 'Unknown / not supplied by event source'`.
- **Supplementing with Shopify Events API:** Our `SHOP_EVENTS_QUERY` (`backend/graphql/queries.js`) shows how a scheduled/enrichment worker can correlate `attributeToUser` and `appTitle` from Shopify's `events` query within a short window after webhook arrival.
- **Before/After Diffs:** Shopify webhooks send current state only. Our MVP maintains `product_snapshots` to diff known prior states; unseen or deleted resources honestly report `previousValues: null`.

---

## 4. Database Choice & Production Migration Path (Section 3.7)
- **MVP Choice (SQLite via `node:sqlite`):** Zero-dependency local persistence with `PRAGMA foreign_keys = ON`, relational integrity across `stores`, `activities`, `webhook_deliveries`, `product_snapshots`, and `activity_alerts`, and immediate portability without Docker or external DB setup.
- **Production Scaling (PostgreSQL):** Uses standard SQL types (`TEXT`, JSON strings convertible to `JSONB`, ISO-8601 UTC timestamps convertible to `TIMESTAMPTZ`) so production deployment can partition `activities` monthly by `event_timestamp_utc` and index `(store_id, event_timestamp_utc DESC)` and GIN-index `changed_fields`.

---

## 5. Architecture Walkthrough Q&A (Section 3.11)

1. **How would you onboard, authenticate, and disconnect multiple Shopify stores securely?**
   Each store connects via OAuth (or scoped Admin API token in `POST /api/stores/connect`), stores only least-privilege scopes, encrypts its access token at rest with AES-256-GCM (`token_reference` in `stores`), and exposes only a masked `token_preview` (`shpat_...xxxx`) to APIs/UI. Disconnecting revokes/deletes the encrypted token, marks `installation_status = 'disconnected'`, and stops enrichment/webhook ingestion while preserving historical audit records according to retention rules.

2. **How do you verify, deduplicate, and process webhook deliveries?**
   Webhook routes (`/api/webhooks/*`) mount `express.raw({ type: 'application/json' })` *before* `express.json()` so `X-Shopify-Hmac-Sha256` is verified against exact raw bytes using `crypto.timingSafeEqual`. `webhook_deliveries.delivery_id` enforces a `UNIQUE` index on `X-Shopify-Webhook-Id` (or SHA-256 body digest), returning `200 OK` (`duplicate: true`) on redeliveries without creating duplicate `activities`. Malformed payloads are logged to `dead_letter` for inspection/retry.

3. **How will the system handle events that arrive late or out of order?**
   Every activity stores `event_timestamp_utc` (source event time) separately from `received_at_utc` (ingestion time) and computes `ingestion_delay_ms`. Events delayed by more than 60 seconds or arriving with an earlier `event_timestamp_utc` than the newest recorded event for that `resource_id` are flagged with `is_late_or_out_of_order = 1`. Snapshot updates only overwrite newer state, and queries sort by `event_timestamp_utc DESC` rather than arrival order.

4. **How will you identify the actor when a webhook does not include a user identity?**
   Standard Shopify resource webhooks omit staff user identity; we never guess or default to the store owner, persisting `actor_type = 'unknown'` and `actor_name = 'Unknown / not supplied by event source'`. In live mode (or when a connected store has an encrypted token), an asynchronous enrichment step queries Shopify's Admin GraphQL `events` API (`SHOP_EVENTS_QUERY`) using the store's credentials to correlate `attributeToUser` or `appTitle`.

5. **How will you capture theme code changes made through Git/CI versus Shopify Admin?**
   Theme edits inside Shopify Admin vs. Git/CI deployments are modeled as distinct event sources. GitHub/CI pipelines emit signed payloads to `POST /api/webhooks/theme-deploy` (`X-Deploy-Signature`) carrying `commit`, `previousCommit`, `branch`, `author`, `filesChanged`, and target `themeId`, while Shopify Admin theme events arrive via `/api/webhooks/shopify` without claiming unavailable full Liquid file diffs.

6. **How would you scale ingestion and querying as the number of stores and events grows?**
   Split the Express ingestion gateway from worker processing using a durable queue (Redis/BullMQ or AWS SQS): the ingestion tier verifies HMAC and enqueues immediately with `200 OK`, stateless workers handle deduplication, snapshot diffing, and rate-limited `Events` API enrichment (with DLQ for poison messages), and PostgreSQL uses time-partitioned `activities` tables with cursor pagination and read replicas.

7. **What data should be retained, for how long, and who should be allowed to access it?**
   Retain audit metadata, resource IDs, actor classifications, and UTC/IST timestamps for an active hot window (e.g., 90 days in PostgreSQL, enforced via `POST /api/activities/retention/purge`) and archive older logs to encrypted object storage (S3/Glacier) for compliance; avoid storing unnecessary customer PII. Access is governed by tenant isolation (`X-Tenant-Scope`), restricting store operators to their own `store_id` (`403` on cross-store access) and limiting global queries, exports, and purges to global admins.

---

## 4. Architecture Walkthrough — Key Questions & Answers (Section 3.11)

1. **How would you onboard, authenticate, and disconnect multiple Shopify stores securely?**
   Each store connects via OAuth (or app installation) and registers in `stores` (`POST /api/stores/connect`). Access tokens are encrypted at rest with AES-256-GCM (`token_reference`) and masked (`token_preview`) in API responses. Disconnecting marks `installation_status = 'disconnected'`, revokes/clears `token_reference`, and stops webhook ingestion for that tenant.
2. **How do you verify, deduplicate, and process webhook deliveries?**
   Webhook routes use `express.raw({ type: 'application/json' })` before JSON parsing so `X-Shopify-Hmac-Sha256` is checked against exact request bytes with `crypto.timingSafeEqual`. `delivery_id` (`X-Shopify-Webhook-Id` or SHA-256 digest) enforces idempotency via a `UNIQUE` constraint in `webhook_deliveries`, returning `200 OK` on duplicates and logging malformed payloads to `dead_letter`.
3. **How will the system handle events that arrive late or out of order?**
   We persist `event_timestamp_utc` separately from `received_at_utc`, compute `ingestion_delay_ms`, and flag `is_late_or_out_of_order = 1` whenever delay exceeds 60 seconds or an event's timestamp precedes the latest stored event for that resource. Queries sort by `event_timestamp_utc DESC`.
4. **How will you identify the actor when a webhook does not include a user identity?**
   We never guess or default to the store owner. Missing attribution is explicitly stored as `actor_type = 'unknown'` / `'Unknown / not supplied by event source'`. In live mode, `enrichActorFromShopifyEvents` asynchronously queries `SHOP_EVENTS_QUERY` (`attributeToUser` / `appTitle`) to enrich attribution when permitted.
5. **How will you capture theme code changes made through Git/CI versus Shopify Admin?**
   Theme Editor/Admin changes and CI/CD deployments use separate event paths: `POST /api/webhooks/theme-deploy` captures Git commit, previous commit, branch, author, and changed files from deployment pipelines, whereas Shopify Admin theme events cannot reliably expose line-level code diffs on their own.
6. **How would you scale ingestion and querying as the number of stores and events grows?**
   Move from synchronous SQLite writes to an ingestion gateway returning `200 OK` after pushing to Redis/BullMQ or AWS SQS, with horizontal worker pools handling normalization, rate-limited Shopify Events enrichment, exponential retries, and a dead-letter queue (DLQ). Store normalized logs in PostgreSQL partitioned monthly by `event_timestamp_utc` with `(store_id, event_timestamp_utc DESC)` indexes.
7. **What data should be retained, for how long, and who should be allowed to access it?**
   Store operational audit logs in hot DB storage for 90 days (enforced via `POST /api/activities/retention/purge`), archive older logs to encrypted object storage (S3/Glacier), minimize PII (store actor IDs/display names rather than unnecessary customer data), and enforce tenant-level authorization (`X-Tenant-Scope`) so operators only view logs for their authorized `store_id`.
