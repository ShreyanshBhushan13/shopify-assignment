# Part 1 — Shopify Theme Development & Admin Configuration

## 1. Files Included
- `sections/multipurpose-listing.liquid` — Main OS 2.0 section + schema supporting Products, Collections, Blog Articles, and Pages.
- `snippets/multipurpose-listing-card.liquid` — Modular card renderer with graceful handling of missing images, optional descriptions, compare-at prices, and custom metafields.
- `assets/multipurpose-listing.css` — Scoped CSS using CSS custom properties (`--mpl-bg`, `--mpl-fg`, `--mpl-cols-desktop`, `--mpl-mobile-cards`, `--mpl-gap`) and `overflow-x: clip` to prevent page-level horizontal overflow.
- `assets/multipurpose-listing.js` — Custom Element (`<multipurpose-listing>`) controller so multiple section instances on the same page operate independently with zero global selectors or duplicate event listeners.
- `templates/index.example.json` — Example OS 2.0 JSON template referencing two independent instances of the section.

## 2. Metafield Definitions (Section 1.2)
Create these definitions in **Shopify Admin → Settings → Custom data**:

1. **Product Metafield**
   - **Name:** Highlight Badge
   - **Namespace and key:** `custom.highlight_badge`
   - **Type:** Single line text
   - **Purpose:** Displays an optional badge (e.g., `"New Arrival"`, `"Bestseller"`) on product cards when `show_metafield_badge` is enabled.

2. **Collection Metafield**
   - **Name:** Collection Tag
   - **Namespace and key:** `custom.collection_tag`
   - **Type:** Single line text
   - **Purpose:** Displays an optional category/season label on collection cards.

3. **Page Metafields (Optional for Page Cards)**
   - `custom.featured_image` (File / Image) — Enables featured images on Shopify `page` objects (which lack a native `page.image` field), with an optional per-block `image_picker` override in the Theme Editor.
   - `custom.summary` (Multi-line text) — Optional excerpt override before falling back to `page.content`.

## 3. Dynamic Sources & Template JSON
- **Dynamic Sources:** In the Shopify Theme Editor, merchant text/URL fields (`heading`, `subheading`, `cta_text`, `cta_url`) and pickers can be bound via the **Connect dynamic source** icon to product/collection/page metafields or metaobjects when placed on `product.json`, `collection.json`, or `page.json`.
- **Template Availability:** The schema uses `"enabled_on": { "templates": ["index", "collection", "product", "blog", "article", "page"] }` and `"presets"` so merchants can add multiple instances anywhere in the Theme Editor. Each instance in `templates/*.json` receives a unique key (e.g. `multipurpose_products`, `multipurpose_articles`), generating a unique `section.id` for CSS/ARIA isolation.

## 4. Handling Unavailable / Unpublished Content
- **Products:** Checks `item != blank and item.title != blank` and displays a `"Sold out"` badge when `item.available == false` without breaking layout. Draft/unpublished products are automatically omitted by Liquid storefront collections/pickers.
- **Articles:** Checks `item.published_at != blank` so scheduled or draft articles do not render.
- **Pages:** Checks `page_obj != blank and page_obj.title != blank`; if no items resolve, renders a clean empty-state prompt for Theme Editor visibility.

## 5. Image Optimization, Performance & Limitations
- Uses Shopify's `image_url` + `image_tag` filters with `widths: '240, 360, 540, 720, 900'`, responsive `sizes` computed from `desktop_columns`, `loading="lazy"`, and `decoding="async"`.
- Zero external JS libraries; `<multipurpose-listing>` uses `ResizeObserver` + `requestAnimationFrame` for smooth arrow state updates.
- **Known Limitation:** Shopify's section schema does not have a native `page_list` setting type, so Pages are selected via repeatable `page_item` blocks (allowing per-page optional image/excerpt overrides).
