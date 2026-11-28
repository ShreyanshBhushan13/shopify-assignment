import { api } from '../api.js';

const FALLBACK_PRODUCTS = [
  {
    id: 'gid://shopify/Product/8101001',
    title: 'Merino Travel Crewneck',
    description: 'Fine-gauge 100% Australian merino wool sweater engineered for temperature regulation.',
    status: 'ACTIVE',
    imageUrl: 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=800&q=80',
    metafieldBadge: 'Bestseller',
    url: '#product-merino-crewneck',
    docContent:
      'Product Documentation:\n- Fabric: 18.5-micron Australian Merino Wool\n- Metafield custom.highlight_badge: "Bestseller"\n- Care: Cold gentle wash, dry flat.',
    variants: [{ price: '128.00', compareAtPrice: '155.00', inventoryQuantity: 42 }],
  },
  {
    id: 'gid://shopify/Product/8101002',
    title: 'Brushed Brass Desk Lamp',
    description: 'Weighted anodized brass task lamp with warm 2700K dimmable LED diffuser.',
    status: 'ACTIVE',
    imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=800&q=80',
    metafieldBadge: 'Studio Pick',
    url: '#product-brass-lamp',
    docContent:
      'Product Documentation:\n- Illumination: 2700K Warm LED, CRI 95+\n- Finish: Brushed solid brass with weighted steel base.',
    variants: [{ price: '210.00', compareAtPrice: null, inventoryQuantity: 17 }],
  },
  {
    id: 'gid://shopify/Product/8101003',
    title: 'Stoneware Pour-Over Carafe',
    description: 'Hand-thrown speckled stoneware dripper and thermal server.',
    status: 'ACTIVE',
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80',
    metafieldBadge: null,
    url: '#product-stoneware-carafe',
    docContent:
      'Product Documentation:\n- Capacity: 600ml thermal stoneware server\n- Origin: Small-batch kiln fired in Kyoto.',
    variants: [{ price: '64.00', compareAtPrice: '78.00', inventoryQuantity: 29 }],
  },
  {
    id: 'gid://shopify/Product/8101005',
    title: 'Organic Linen Overshirt',
    description: 'Garment-washed European flax overshirt with corozo nut buttons.',
    status: 'ACTIVE',
    imageUrl: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=800&q=80',
    metafieldBadge: 'Limited',
    url: '#product-linen-overshirt',
    docContent:
      'Product Documentation:\n- Material: 100% OEKO-TEX certified European flax linen\n- Status: Out-of-stock state verified cleanly on card.',
    variants: [{ price: '112.00', compareAtPrice: '135.00', inventoryQuantity: 0 }],
  },
];

const SAMPLE_COLLECTIONS = [
  {
    title: 'Winter Capsule 2026',
    description: 'Fine-gauge merino layers and weatherproof outerwear engineered for travel.',
    imageUrl: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=80',
    metafieldTag: 'Seasonal',
    url: '#collection-winter',
    docContent:
      'Collection Brief (custom.collection_tag = "Seasonal"):\nAutomated smart collection matching tag "season:winter-26". Includes knitwear, outerwear, and merino travel layers.',
  },
  {
    title: 'Workspace Lighting',
    description: 'Warm architectural task lamps and brushed metal desk accessories.',
    imageUrl: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?auto=format&fit=crop&w=800&q=80',
    metafieldTag: 'Curated',
    url: '#collection-lighting',
    docContent:
      'Collection Brief (custom.collection_tag = "Curated"):\nHand-curated architectural lighting fixtures selected for low-glare studio environments.',
  },
  {
    title: 'Ceramic Pour-Over Bar',
    description: 'Small-batch stoneware vessels fired in Kyoto for daily rituals.',
    imageUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
    metafieldTag: 'Artisan',
    url: '#collection-ceramics',
    docContent:
      'Collection Brief (custom.collection_tag = "Artisan"):\nFeatures speckled clay carafes, tasting cups, and bamboo dripper stands.',
  },
  {
    title: 'Everyday Carry',
    description: 'Vegetable-tanned leather folios and modular canvas organizers.',
    imageUrl: '',
    metafieldTag: 'New',
    url: '#collection-edc',
    docContent:
      'Collection Brief (Missing Image Test):\nDemonstrates graceful fallback placeholder rendering when collection.image is blank in Shopify Admin.',
  },
  {
    title: 'Botanical Home',
    description: 'Cold-pressed essential oil room mists and cedarwood diffusers.',
    imageUrl: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
    metafieldTag: null,
    url: '#collection-botanical',
    docContent:
      'Collection Brief:\nSmall-batch botanical sprays and ceramic diffusers blended without synthetic stabilizers.',
  },
];

const SAMPLE_ARTICLES = [
  {
    title: 'Designing Calm Workspaces with Warm Task Lighting',
    publishedAt: 'Nov 18, 2026',
    isoDate: '2026-11-18',
    excerpt: 'Why color rendering index and Kelvin warmth dramatically shape evening focus.',
    imageUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80',
    url: '#article-lighting',
    docContent:
      'Full Journal Article:\nOverhead cool fluorescent lighting increases visual fatigue late in the day. Pairing a 2700K directional brass task lamp with high CRI (95+) preserves accurate color perception while keeping ambient contrast calm and focused.',
  },
  {
    title: 'Inside Our Australian Merino Mill Partnership',
    publishedAt: 'Nov 11, 2026',
    isoDate: '2026-11-11',
    excerpt: 'Traceable 18.5-micron yarn spun for packability without synthetic blends.',
    imageUrl: 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=800&q=80',
    url: '#article-merino',
    docContent:
      'Full Journal Article:\nOur knitwear begins with certified single-origin farms in Tasmania. High-twist spinning improves natural crease recovery so a crewneck folds flat in carry-on luggage and wears cleanly straight out of the bag.',
  },
  {
    title: 'Water Temperature & Grind Ratios for Clean Pour-Over',
    publishedAt: 'Nov 03, 2026',
    isoDate: '2026-11-03',
    excerpt: 'A practical 3-minute brew guide calibrated for our 600ml stoneware carafe.',
    imageUrl: 'https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=800&q=80',
    url: '#article-coffee',
    docContent:
      'Full Journal Article:\n1. Rinse filter and pre-warm the stoneware carafe.\n2. Dose 24g medium-fine coffee to 380g water at 93°C.\n3. Bloom with 50g water for 40 seconds, then pour in concentric circles until 2:45.',
  },
  {
    title: 'Care Guide: Vegetable-Tanned Leather Patina',
    publishedAt: 'Oct 27, 2026',
    isoDate: '2026-10-27',
    excerpt: 'How natural oils and sunlight age full-grain hides over the first year.',
    imageUrl: '',
    url: '#article-leather',
    docContent:
      'Full Journal Article:\nUnlike chrome-tanned coated hides, full-grain vegetable-tanned leather darkens gradually to rich amber. Wipe lightly with a dry cotton cloth and condition sparingly once every six months.',
  },
];

const SAMPLE_PAGES = [
  {
    title: 'Our Craft & Materials Philosophy',
    excerpt: 'Every material is selected for repairability, longevity, and low-impact dyeing.',
    imageUrl: 'https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=800&q=80',
    url: '#page-craft',
    docContent:
      'Shopify Page Document (/pages/craft-and-materials):\nWe partner directly with family-owned mills, ceramicists, and metalworkers. Because Shopify page objects do not include a native image field, this card reads page.metafields.custom.featured_image with a block-level image_picker override.',
  },
  {
    title: 'Showroom Appointments — Bengaluru & Mumbai',
    excerpt: 'Book a private styling or architectural lighting consultation with our studio team.',
    imageUrl: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=800&q=80',
    url: '#page-showrooms',
    docContent:
      'Shopify Page Document (/pages/showrooms):\nIndiranagar Studio (Bengaluru): Tue–Sun, 11:00 AM – 7:30 PM IST.\nKala Ghoda Gallery (Mumbai): Wed–Sun, 11:30 AM – 8:00 PM IST.',
  },
  {
    title: 'Shipping, Returns & Lifetime Repairs',
    excerpt: 'Complimentary 30-day exchanges and lifetime hardware repair across all leather goods.',
    imageUrl: '',
    url: '#page-shipping',
    docContent:
      'Shopify Page Document (/pages/shipping-and-returns):\nOrders ship within 24 business hours. Returns are accepted within 30 days in unworn condition, and brass buckles/snaps are covered by lifetime repair.',
  },
  {
    title: 'Trade & Hospitality Program',
    excerpt: 'Volume pricing and custom finishes for interior architects and boutique hotels.',
    imageUrl: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=800&q=80',
    url: '#page-trade',
    docContent:
      'Shopify Page Document (/pages/trade-program):\nRegistered interior architects and hospitality buyers receive tiered trade pricing, custom cord lengths on lighting, and dedicated sample boxes.',
  },
];

const PLACEHOLDER_SVG = `
  <div class="mpl-card__placeholder" aria-hidden="true">
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
      <circle cx="8.5" cy="8.5" r="1.5"></circle>
      <polyline points="21 15 16 10 5 21"></polyline>
    </svg>
  </div>
`;

export async function renderStorefrontStudio(container, ctx) {
  const { escapeHtml, openModal, showToast, getHealth } = ctx;
  const health = getHealth?.();
  const liveStoreDomain = health?.mode === 'live' ? health.storeDomain : '';

  let liveProducts = [...FALLBACK_PRODUCTS];
  try {
    const res = await api.getProducts({ limit: 12 });
    if (res?.products?.length) {
      liveProducts = res.products.map((p, idx) => ({
        ...p,
        url:
          liveStoreDomain && p.handle
            ? `https://${liveStoreDomain}/products/${p.handle}`
            : `#product-${p.id.split('/').pop()}`,
        metafieldBadge: p.tags?.includes('bestseller')
          ? 'Bestseller'
          : p.tags?.includes('limited')
            ? 'Limited'
            : idx === 0
              ? 'Featured'
              : null,
      }));
    }
  } catch {
    // Graceful frontend fallback
  }

  const settings = {
    contentType: 'products',
    heading: 'Featured Storefront Showcase',
    subheading: 'Live preview powered by the exact Part 1 Liquid CSS & multi-instance Vanilla JS',
    maxItems: 6,
    desktopCols: 4,
    mobileCardSize: '1.25',
    cardSpacing: 18,
    backgroundColor: '#ffffff',
    textColor: '#0f172a',
    ctaText: 'View all',
    ctaUrl: '#collections-all',
    enableSlider: true,
    showArrows: true,
    showViewAll: true,
    showMetafieldBadge: true,
    showSecondInstance: false,
    device: 'desktop',
  };

  container.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Part 1 — Reusable Storefront Section Studio</h2>
        <p>Interactive preview of the reusable listing section across all 4 content types and device sizes.</p>
      </div>
      <div class="btn-group">
        <button class="btn btn--sm is-device-btn" data-device="desktop" type="button">Desktop</button>
        <button class="btn btn--sm is-device-btn" data-device="tablet" type="button">Tablet (780px)</button>
        <button class="btn btn--sm is-device-btn" data-device="mobile" type="button">Mobile (390px)</button>
        <button class="btn btn--sm btn--primary" id="mpl-refresh-products" type="button">Sync Live Products</button>
      </div>
    </div>

    <div class="studio-layout">
      <aside class="card studio-controls" aria-label="Theme Editor settings">
        <h3 class="card__title">Theme Editor Controls</h3>
        <div class="form-grid">
          <div class="field field--full">
            <label for="ctl-content-type">Content Type</label>
            <select id="ctl-content-type" class="select">
              <option value="products">Products (synced from Part 2 API)</option>
              <option value="collections">Collections</option>
              <option value="articles">Blog articles</option>
              <option value="pages">Pages</option>
            </select>
          </div>
          <div class="field field--full">
            <label for="ctl-heading">Section Heading</label>
            <input id="ctl-heading" class="input" type="text" value="${escapeHtml(settings.heading)}" />
          </div>
          <div class="field field--full">
            <label for="ctl-subheading">Subheading</label>
            <input id="ctl-subheading" class="input" type="text" value="${escapeHtml(settings.subheading)}" />
          </div>
          <div class="field">
            <label for="ctl-max-items">Max Items</label>
            <input id="ctl-max-items" class="input" type="number" min="2" max="12" value="${settings.maxItems}" />
          </div>
          <div class="field">
            <label for="ctl-desktop-cols">Desktop Columns</label>
            <input id="ctl-desktop-cols" class="input" type="number" min="2" max="6" value="${settings.desktopCols}" />
          </div>
          <div class="field">
            <label for="ctl-mobile-size">Mobile Per View</label>
            <select id="ctl-mobile-size" class="select">
              <option value="1">1 card</option>
              <option value="1.25" selected>1.25 cards (peek)</option>
              <option value="1.5">1.5 cards</option>
              <option value="2">2 cards</option>
            </select>
          </div>
          <div class="field">
            <label for="ctl-spacing">Card Spacing (px)</label>
            <input id="ctl-spacing" class="input" type="number" min="8" max="36" step="2" value="${settings.cardSpacing}" />
          </div>
          <div class="field">
            <label for="ctl-bg">Background Colour</label>
            <input id="ctl-bg" class="input" type="color" value="${settings.backgroundColor}" />
          </div>
          <div class="field">
            <label for="ctl-fg">Text Colour</label>
            <input id="ctl-fg" class="input" type="color" value="${settings.textColor}" />
          </div>
          <div class="field">
            <label for="ctl-cta-text">CTA Text</label>
            <input id="ctl-cta-text" class="input" type="text" value="${escapeHtml(settings.ctaText)}" />
          </div>
          <div class="field">
            <label for="ctl-cta-url">CTA URL</label>
            <input id="ctl-cta-url" class="input" type="text" value="${escapeHtml(settings.ctaUrl)}" />
          </div>
        </div>

        <hr style="border:0;border-top:1px solid var(--border);margin:6px 0;" />

        <label class="toggle-row">
          <span>Enable horizontal slider</span>
          <input id="ctl-slider" type="checkbox" checked />
        </label>
        <label class="toggle-row">
          <span>Show prev/next arrows</span>
          <input id="ctl-arrows" type="checkbox" checked />
        </label>
        <label class="toggle-row">
          <span>Show View All link</span>
          <input id="ctl-view-all" type="checkbox" checked />
        </label>
        <label class="toggle-row">
          <span>Show metafield badges</span>
          <input id="ctl-metafield" type="checkbox" checked />
        </label>
        <label class="toggle-row">
          <span>Test 2nd section instance on page</span>
          <input id="ctl-second" type="checkbox" />
        </label>
      </aside>

      <div class="preview-stage">
        <div class="viewport-frame">
          <div id="mpl-device-frame" class="viewport-frame__inner" data-device="desktop">
            <div id="mpl-preview-mount"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  function getItemsByType(type) {
    if (type === 'products') return liveProducts.filter((p) => p.status !== 'ARCHIVED');
    if (type === 'collections') return SAMPLE_COLLECTIONS;
    if (type === 'articles') return SAMPLE_ARTICLES;
    return SAMPLE_PAGES;
  }

  function openItemDocModal(type, itemIndex) {
    const items = getItemsByType(type);
    const item = items[itemIndex];
    if (!item) return;

    if (type === 'products') {
      const v = item.variants?.[0] || {};
      const wrap = document.createElement('div');
      wrap.className = 'form-grid';
      wrap.innerHTML = `
        ${
          item.imageUrl
            ? `<div class="field field--full">
                <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px;border:1px solid var(--border);" />
              </div>`
            : ''
        }
        <div class="field field--full">
          <p style="margin:0 0 6px;font-size:1.05rem;font-weight:700;">${escapeHtml(item.title)}</p>
          <p style="margin:0;color:var(--text-muted);">${escapeHtml(item.description || 'No description provided.')}</p>
        </div>
        <div class="field">
          <label>Price</label>
          <div><strong>\$${escapeHtml(v.price ?? '0.00')}</strong>${
            v.compareAtPrice ? ` <s style="color:var(--text-faint);">\$${escapeHtml(v.compareAtPrice)}</s>` : ''
          }</div>
        </div>
        <div class="field">
          <label>Availability</label>
          <div>${Number(v.inventoryQuantity) === 0 ? 'Sold out' : `${escapeHtml(v.inventoryQuantity ?? 0)} in stock`}</div>
        </div>
        ${
          liveStoreDomain && item.handle
            ? `<div class="field field--full" style="display:flex;justify-content:flex-end;margin-top:4px;">
                <a class="btn btn--primary" href="https://${escapeHtml(liveStoreDomain)}/products/${escapeHtml(item.handle)}" target="_blank" rel="noopener noreferrer">Open in Shopify Store &nearr;</a>
              </div>`
            : ''
        }
      `;
      openModal(item.title, wrap);
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'form-grid';
    wrap.innerHTML = `
      ${
        item.imageUrl
          ? `<div class="field field--full">
              <img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px;border:1px solid var(--border);" />
            </div>`
          : ''
      }
      <div class="field field--full">
        <p style="margin:0 0 6px;font-size:1.05rem;font-weight:700;">${escapeHtml(item.title)}</p>
        <p style="margin:0;color:var(--text-muted);">${escapeHtml(item.excerpt || item.description || '')}</p>
      </div>
    `;

    openModal(item.title, wrap);
  }

  function openViewAllModal(type) {
    const items = getItemsByType(type);
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <p style="margin-top:0;color:var(--text-muted);">
        All active <strong>${escapeHtml(type)}</strong> items (${items.length}).
      </p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Title</th><th>Action</th></tr>
          </thead>
          <tbody>
            ${items
              .map(
                (it, idx) => `
              <tr>
                <td><strong>${escapeHtml(it.title)}</strong></td>
                <td><button type="button" class="btn btn--sm btn--primary view-all-open" data-idx="${idx}">View</button></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    const close = openModal(`${settings.ctaText || 'View all'} — ${type}`, wrap);
    wrap.querySelectorAll('.view-all-open').forEach((btn) => {
      btn.addEventListener('click', () => {
        close();
        openItemDocModal(type, Number(btn.dataset.idx));
      });
    });
  }

  function buildCardHtml(type, item, index) {
    const imgHtml = item.imageUrl
      ? `<img class="mpl-card__img" src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" />`
      : PLACEHOLDER_SVG;

    const badge =
      settings.showMetafieldBadge && (item.metafieldBadge || item.metafieldTag)
        ? `<span class="mpl-card__badge">${escapeHtml(item.metafieldBadge || item.metafieldTag)}</span>`
        : '';

    let extraBody = '';
    if (type === 'products') {
      const v = item.variants?.[0] || { price: '0.00', compareAtPrice: null, inventoryQuantity: 1 };
      const soldOut = Number(v.inventoryQuantity) === 0 ? `<span class="mpl-card__status-pill">Sold out</span>` : '';
      const compare =
        v.compareAtPrice && Number(v.compareAtPrice) > Number(v.price)
          ? `<s class="mpl-card__compare-price">\$${escapeHtml(v.compareAtPrice)}</s>`
          : '';
      extraBody = `
        <div class="mpl-card__price-row">
          ${soldOut}
          <span class="mpl-card__price">\$${escapeHtml(v.price)}</span>
          ${compare}
        </div>
      `;
    } else if (type === 'collections' && item.description) {
      extraBody = `<p class="mpl-card__excerpt">${escapeHtml(item.description)}</p>`;
    } else if (type === 'articles' || type === 'pages') {
      extraBody = item.excerpt ? `<p class="mpl-card__excerpt">${escapeHtml(item.excerpt)}</p>` : '';
    }

    const dateMeta =
      type === 'articles' && item.publishedAt
        ? `<time class="mpl-card__meta" datetime="${escapeHtml(item.isoDate)}">${escapeHtml(item.publishedAt)}</time>`
        : '';

    return `
      <li class="mpl-slide" data-mpl-slide>
        <article class="mpl-card mpl-card--${escapeHtml(type)}">
          <a class="mpl-card__media-link" href="${escapeHtml(item.url || '#')}" data-card-type="${escapeHtml(type)}" data-card-index="${index}" tabindex="-1" aria-hidden="true">
            <div class="mpl-card__media">
              ${imgHtml}
              ${badge}
            </div>
          </a>
          <div class="mpl-card__body">
            ${dateMeta}
            <h3 class="mpl-card__title">
              <a class="mpl-card__title-link" href="${escapeHtml(item.url || '#')}" data-card-type="${escapeHtml(type)}" data-card-index="${index}">${escapeHtml(item.title)}</a>
            </h3>
            ${extraBody}
          </div>
        </article>
      </li>
    `;
  }

  function renderSectionInstance(instanceId, type, headingOverride = null, bgOverride = null, fgOverride = null) {
    const items = getItemsByType(type).slice(0, settings.maxItems);
    const title = headingOverride || settings.heading;
    const bg = bgOverride || settings.backgroundColor;
    const fg = fgOverride || settings.textColor;

    const arrowsHtml =
      settings.enableSlider && settings.showArrows
        ? `
          <div class="mpl-controls" role="group" aria-label="Carousel navigation">
            <button type="button" class="mpl-btn mpl-btn--prev" data-mpl-prev aria-label="Previous items" disabled>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
            </button>
            <button type="button" class="mpl-btn mpl-btn--next" data-mpl-next aria-label="Next items">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
          </div>
        `
        : '';

    const viewAllHtml =
      settings.showViewAll && settings.ctaText
        ? `
          <a class="mpl-view-all" href="${escapeHtml(settings.ctaUrl || '#')}" data-view-all-type="${escapeHtml(type)}">
            <span>${escapeHtml(settings.ctaText)}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
          </a>
        `
        : '';

    return `
      <section
        class="mpl-section"
        data-section-id="${instanceId}"
        data-content-type="${type}"
        style="
          --mpl-bg: ${bg};
          --mpl-fg: ${fg};
          --mpl-cols-desktop: ${settings.desktopCols};
          --mpl-mobile-cards: ${settings.mobileCardSize};
          --mpl-gap: ${settings.cardSpacing}px;
        "
      >
        <multipurpose-listing class="mpl-container" data-slider-enabled="${settings.enableSlider}" data-section-id="${instanceId}">
          <header class="mpl-header">
            <div class="mpl-header__text">
              <h2 class="mpl-heading">${escapeHtml(title)}</h2>
              ${settings.subheading ? `<p class="mpl-subheading">${escapeHtml(settings.subheading)}</p>` : ''}
            </div>
            <div class="mpl-header__actions">
              ${arrowsHtml}
              ${viewAllHtml}
            </div>
          </header>

          <div class="mpl-viewport">
            <ul class="mpl-track ${settings.enableSlider ? 'mpl-track--slider' : 'mpl-track--grid'}" data-mpl-track tabindex="0" role="region" aria-label="${escapeHtml(title)}">
              ${items.map((item, idx) => buildCardHtml(type, item, idx)).join('')}
            </ul>
          </div>
        </multipurpose-listing>
      </section>
    `;
  }

  function updatePreview() {
    const mount = container.querySelector('#mpl-preview-mount');
    const frame = container.querySelector('#mpl-device-frame');

    frame?.setAttribute('data-device', settings.device);
    container.querySelectorAll('.is-device-btn').forEach((b) => {
      b.classList.toggle('btn--primary', b.dataset.device === settings.device);
    });

    let html = renderSectionInstance('preview-1', settings.contentType);
    if (settings.showSecondInstance) {
      const secondaryType = settings.contentType === 'articles' ? 'collections' : 'articles';
      html += renderSectionInstance(
        'preview-2',
        secondaryType,
        `Second Independent Instance (${secondaryType})`,
        '#f8fafc',
        '#0f172a'
      );
    }
    mount.innerHTML = html;

    // Make all card links & View All links active
    mount.querySelectorAll('[data-card-index]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        openItemDocModal(link.dataset.cardType, Number(link.dataset.cardIndex));
      });
    });

    mount.querySelectorAll('[data-view-all-type]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        openViewAllModal(link.dataset.viewAllType);
      });
    });
  }

  const bindInput = (selector, key, parser = (v) => v) => {
    const el = container.querySelector(selector);
    el?.addEventListener('input', () => {
      settings[key] = el.type === 'checkbox' ? el.checked : parser(el.value);
      updatePreview();
    });
    el?.addEventListener('change', () => {
      settings[key] = el.type === 'checkbox' ? el.checked : parser(el.value);
      updatePreview();
    });
  };

  bindInput('#ctl-content-type', 'contentType');
  bindInput('#ctl-heading', 'heading');
  bindInput('#ctl-subheading', 'subheading');
  bindInput('#ctl-max-items', 'maxItems', Number);
  bindInput('#ctl-desktop-cols', 'desktopCols', Number);
  bindInput('#ctl-mobile-size', 'mobileCardSize');
  bindInput('#ctl-spacing', 'cardSpacing', Number);
  bindInput('#ctl-bg', 'backgroundColor');
  bindInput('#ctl-fg', 'textColor');
  bindInput('#ctl-cta-text', 'ctaText');
  bindInput('#ctl-cta-url', 'ctaUrl');
  bindInput('#ctl-slider', 'enableSlider');
  bindInput('#ctl-arrows', 'showArrows');
  bindInput('#ctl-view-all', 'showViewAll');
  bindInput('#ctl-metafield', 'showMetafieldBadge');
  bindInput('#ctl-second', 'showSecondInstance');

  container.querySelectorAll('.is-device-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.device = btn.dataset.device;
      updatePreview();
    });
  });

  container.querySelector('#mpl-refresh-products')?.addEventListener('click', async () => {
    try {
      const res = await api.getProducts({ limit: 12 });
      liveProducts = res.products.map((p) => ({
        ...p,
        url:
          liveStoreDomain && p.handle
            ? `https://${liveStoreDomain}/products/${p.handle}`
            : `#product-${p.id.split('/').pop()}`,
      }));
      updatePreview();
      showToast(`Synced ${liveProducts.length} products from backend API.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  updatePreview();
}
