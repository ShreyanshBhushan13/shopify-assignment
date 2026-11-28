# Sample Event & API Payloads (Redacted)

All tokens, secrets, email addresses, and store domains below are redacted or replaced with sandbox placeholders.

---

## 1. Shopify `products/update` Webhook Payload (Redacted)

**Headers:**
```http
Content-Type: application/json
X-Shopify-Topic: products/update
X-Shopify-Shop-Domain: [REDACTED-STORE].myshopify.com
X-Shopify-Webhook-Id: wh_9d4e21a0-8f1c-4c7e-b221-109283746500
X-Shopify-Hmac-Sha256: [BASE64_HMAC_SHA256_SIGNATURE]
```

**Body:**
```json
{
  "id": 8101001,
  "admin_graphql_api_id": "gid://shopify/Product/8101001",
  "title": "Merino Travel Crewneck",
  "vendor": "Atelier Nord",
  "product_type": "Apparel",
  "status": "active",
  "updated_at": "2026-11-27T15:30:12Z",
  "variants": [
    {
      "id": 4101001,
      "title": "Charcoal / M",
      "sku": "AN-MER-CHR-M",
      "price": "132.00",
      "compare_at_price": "155.00",
      "inventory_item_id": 5101001,
      "inventory_quantity": 35
    }
  ]
}
```
> **Actor & Diff Note:** Standard Shopify resource webhooks omit `user_id` / staff email. Ingestion persists `actorName: "Unknown / not supplied by event source"` (`actorType: "unknown"`) and attempts optional `SHOP_EVENTS_QUERY` enrichment in live mode.

---

## 2. Normalized Activity Record (UTC Stored → IST Displayed)

```json
{
  "id": "act_8f1c209b4410",
  "storeId": "store_flagship",
  "storeName": "Kanso Home Goods (EU)",
  "shopDomain": "kanso-home-eu.myshopify.com",
  "category": "collections",
  "resourceType": "Collection",
  "resourceId": "gid://shopify/Collection/4401009",
  "resourceName": "Winter Capsule 2026",
  "action": "created",
  "actorName": "Ananya Rao",
  "actorType": "staff",
  "source": "shopify_events_api",
  "changedFields": ["title", "ruleSet"],
  "previousValues": null,
  "updatedValues": {
    "title": "Winter Capsule 2026",
    "rule": "tag == season:winter-26"
  },
  "eventTimestampUtc": "2026-11-27T13:20:00.000Z",
  "eventTimestampIst": "27 Nov 2026, 06:50:00 pm IST",
  "receivedAtUtc": "2026-11-27T13:20:01.420Z",
  "receivedAtIst": "27 Nov 2026, 06:50:01 pm IST",
  "outsideDeploymentWindow": false
}
```

---

## 3. Git / CI Theme Deployment Webhook (`POST /api/webhooks/theme-deploy`)

```json
{
  "shopDomain": "[REDACTED-STORE].myshopify.com",
  "themeId": "theme_14029910",
  "themeName": "Dawn Custom v4.13",
  "commit": "8c4e21b",
  "previousCommit": "5a11d0f",
  "branch": "main",
  "author": "Meera Nair",
  "filesChanged": [
    "sections/multipurpose-listing.liquid",
    "assets/multipurpose-listing.css"
  ],
  "deployedAt": "2026-11-27T15:10:00Z"
}
```

---

## 4. Part 2 GraphQL `inventorySetQuantities` Variables (`2025-01`)

```json
{
  "input": {
    "name": "available",
    "reason": "correction",
    "ignoreCompareQuantity": true,
    "quantities": [
      {
        "inventoryItemId": "gid://shopify/InventoryItem/5101001",
        "locationId": "gid://shopify/Location/9001001",
        "quantity": 35
      }
    ]
  }
}
```
