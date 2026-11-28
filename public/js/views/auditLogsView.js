import { api } from '../api.js';

export async function renderAuditLogsView(container, ctx) {
  const { escapeHtml, openModal, showToast, subscribeActivities } = ctx;

  const state = {
    stores: [],
    tenantScope: 'all',
    filters: {
      storeId: 'all',
      category: 'all',
      action: 'all',
      actorType: 'all',
      search: '',
      from: '',
      to: '',
      limit: 12,
      offset: 0,
    },
    total: 0,
    activities: [],
    summary: null,
    lastDuplicateId: null,
  };

  container.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Part 3 — Centralized Multi-Store Audit Logs (IST)</h2>
        <p>Multi-store activity trail with HMAC verification, IST timestamps, actor attribution, and live updates.</p>
      </div>
      <div class="btn-group">
        <select id="p3-tenant-scope" class="select" style="width:auto;" aria-label="Tenant Authorization Scope">
          <option value="all">Role: Global Admin (All Stores)</option>
        </select>
        <button id="p3-simulate-btn" class="btn" type="button">Simulate Event</button>
        <button id="p3-alerts-btn" class="btn" type="button">Alerts</button>
        <button id="p3-deliveries-btn" class="btn" type="button">Deliveries &amp; DLQ</button>
        <button id="p3-retention-btn" class="btn" type="button">Retention</button>
        <button id="p3-connect-store" class="btn" type="button">+ Connect Store</button>
        <a id="p3-export-csv" class="btn btn--primary" href="/api/activities/export">Export CSV</a>
      </div>
    </div>

    <div id="p3-kpis" class="kpi-grid"></div>

    <div class="card">
      <div class="toolbar">
        <div class="toolbar__group">
          <select id="f-store" class="select" style="width:auto;" aria-label="Filter by store"></select>
          <select id="f-category" class="select" style="width:auto;" aria-label="Filter by category">
            <option value="all">All Categories</option>
            <option value="products">Products</option>
            <option value="collections">Collections</option>
            <option value="discounts">Discounts</option>
            <option value="themes">Themes &amp; Code</option>
            <option value="settings">Settings</option>
          </select>
          <select id="f-action" class="select" style="width:auto;" aria-label="Filter by action">
            <option value="all">All Actions</option>
            <option value="created">Created</option>
            <option value="updated">Updated</option>
            <option value="deleted">Deleted</option>
            <option value="activated">Activated</option>
            <option value="deployed">Deployed</option>
          </select>
          <select id="f-actor" class="select" style="width:auto;" aria-label="Filter by actor type">
            <option value="all">All Actors</option>
            <option value="staff">Staff</option>
            <option value="app">App</option>
            <option value="api">API</option>
            <option value="ci_cd">Git / CI-CD</option>
            <option value="unknown">Unknown / Missing</option>
          </select>
          <input id="f-search" class="input" style="width:220px;" type="search" placeholder="Search resource, ID, actor..." />
        </div>
        <div class="toolbar__group">
          <input id="f-from" class="input" style="width:auto;" type="date" title="From date" />
          <input id="f-to" class="input" style="width:auto;" type="date" title="To date" />
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Timestamp (IST)</th>
              <th>Store</th>
              <th>Category &amp; Action</th>
              <th>Resource &amp; Activity</th>
              <th>Actor Attribution</th>
              <th>Source / Changes</th>
            </tr>
          </thead>
          <tbody id="p3-tbody">
            <tr><td colspan="6">Loading audit events...</td></tr>
          </tbody>
        </table>
      </div>

      <div class="toolbar" style="margin-top:14px;margin-bottom:0;">
        <span id="p3-page-info" style="font-size:0.83rem;color:var(--text-muted);"></span>
        <div class="btn-group">
          <button id="p3-prev" class="btn btn--sm" type="button" disabled>&larr; Previous</button>
          <button id="p3-next" class="btn btn--sm" type="button" disabled>Next &rarr;</button>
        </div>
      </div>
    </div>
  `;

  async function refreshAll() {
    const effectiveStoreFilter = state.tenantScope === 'all' ? state.filters.storeId : state.tenantScope;
    const [storesRes, summaryRes, actRes] = await Promise.all([
      api.getStores(),
      api.getActivitySummary(effectiveStoreFilter, state.tenantScope),
      api.getActivities({ ...state.filters, storeId: effectiveStoreFilter }, state.tenantScope),
    ]);

    state.stores = storesRes.stores || [];
    state.summary = summaryRes;
    state.activities = actRes.activities || [];
    state.total = actRes.total || 0;

    renderStoresDropdown();
    renderTenantScopeDropdown();
    renderKpis();
    renderTable();

    const exportBtn = container.querySelector('#p3-export-csv');
    if (exportBtn) {
      exportBtn.href = api.getExportUrl({ ...state.filters, storeId: effectiveStoreFilter }, state.tenantScope);
    }
  }

  function renderTenantScopeDropdown() {
    const sel = container.querySelector('#p3-tenant-scope');
    if (!sel) return;
    sel.innerHTML = [
      `<option value="all" ${state.tenantScope === 'all' ? 'selected' : ''}>Role: Global Admin (All Stores)</option>`,
      ...state.stores.map(
        (s) =>
          `<option value="${escapeHtml(s.id)}" ${state.tenantScope === s.id ? 'selected' : ''}>Tenant Scoped: ${escapeHtml(s.storeName)}</option>`
      ),
    ].join('');
  }

  function renderStoresDropdown() {
    const sel = container.querySelector('#f-store');
    if (!sel) return;
    const current = state.filters.storeId;
    sel.innerHTML = [
      `<option value="all">All Connected Stores (${state.stores.length})</option>`,
      ...state.stores.map(
        (s) =>
          `<option value="${escapeHtml(s.id)}" ${s.id === current ? 'selected' : ''}>${escapeHtml(s.storeName)} (${escapeHtml(s.shopDomain)})</option>`
      ),
    ].join('');
  }

  function renderKpis() {
    const s = state.summary;
    if (!s) return;
    container.querySelector('#p3-kpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-card__label">Total Audit Events</div>
        <div class="kpi-card__value">${s.totalEvents}</div>
        <div class="kpi-card__hint">Normalized &amp; persisted in UTC</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Connected Stores</div>
        <div class="kpi-card__value">${s.connectedStores}</div>
        <div class="kpi-card__hint">Tenant-isolated store registry</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Unknown Actor Events</div>
        <div class="kpi-card__value" style="color:var(--warn);">${s.unknownActors}</div>
        <div class="kpi-card__hint">Explicitly flagged instead of guessed</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__label">Late / Out-of-Order</div>
        <div class="kpi-card__value">${s.lateEvents}</div>
        <div class="kpi-card__hint">Event time vs ingestion delay &gt; 60s</div>
      </div>
    `;
  }

  const SOURCE_LABELS = {
    shopify_webhook: 'Shopify Webhook',
    shopify_events_api: 'Shopify Events API',
    admin_graphql_api: 'Admin GraphQL API',
    git_ci_cd: 'Git / CI-CD',
    simulated: 'Simulated',
  };

  function formatSource(source) {
    return SOURCE_LABELS[source] || source || 'Unknown';
  }

  function formatDiffCell(val) {
    if (val === null || val === undefined || val === '') {
      return '<span style="color:var(--text-faint);">—</span>';
    }
    const text = typeof val === 'object' ? JSON.stringify(val) : String(val);
    return `<span class="mono">${escapeHtml(text)}</span>`;
  }

  function renderTable() {
    const tbody = container.querySelector('#p3-tbody');
    if (!state.activities.length) {
      tbody.innerHTML = '<tr><td colspan="6">No audit logs match the selected filters.</td></tr>';
    } else {
      tbody.innerHTML = state.activities
        .map((a) => {
          const actorBadge =
            a.actorType === 'unknown'
              ? `<span class="badge badge--warn">${escapeHtml(a.actorName)}</span>`
              : `<span class="badge badge--info">${escapeHtml(a.actorType.toUpperCase())}</span> <strong>${escapeHtml(a.actorName)}</strong>`;

          const lateBadge = a.isLateOrOutOfOrder
            ? `<span class="badge badge--danger" title="Delayed or out-of-order delivery">Late (${Math.round(a.ingestionDelayMs / 1000)}s)</span>`
            : '';
          const offHoursBadge = a.outsideDeploymentWindow
            ? `<span class="badge badge--warn" title="Occurred outside approved 09:00-21:00 IST window">Off-Hours</span>`
            : '';

          return `
            <tr class="is-clickable" data-activity-id="${escapeHtml(a.id)}">
              <td>
                <div style="font-weight:600;white-space:nowrap;">${escapeHtml(a.eventTimestampIst)}</div>
                <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px;">${lateBadge}${offHoursBadge}</div>
              </td>
              <td>
                <strong>${escapeHtml(a.storeName)}</strong>
                <div style="font-size:0.78rem;color:var(--text-faint);">${escapeHtml(a.shopDomain)}</div>
              </td>
              <td>
                <span class="badge">${escapeHtml(a.category)}</span>
                <span class="badge badge--active">${escapeHtml(a.action)}</span>
              </td>
              <td>
                <strong>${escapeHtml(a.resourceName)}</strong>
                <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(a.description)}</div>
              </td>
              <td>${actorBadge}</td>
              <td>
                <div style="font-weight:500;">${escapeHtml(formatSource(a.source))}</div>
                <div style="font-size:0.78rem;color:var(--text-faint);">
                  ${a.changedFields.length ? `Changed: ${escapeHtml(a.changedFields.join(', '))}` : 'View details'}
                </div>
              </td>
            </tr>
          `;
        })
        .join('');

      tbody.querySelectorAll('tr[data-activity-id]').forEach((row) => {
        row.addEventListener('click', () => showActivityDetail(row.dataset.activityId));
      });
    }

    const start = state.total === 0 ? 0 : state.filters.offset + 1;
    const end = Math.min(state.filters.offset + state.activities.length, state.total);
    container.querySelector('#p3-page-info').textContent = `Showing ${start}–${end} of ${state.total} events`;
    container.querySelector('#p3-prev').disabled = state.filters.offset === 0;
    container.querySelector('#p3-next').disabled = end >= state.total;
  }

  async function showActivityDetail(id) {
    try {
      const { activity: a } = await api.getActivityById(id, state.tenantScope);
      const prevObj = a.previousValues && typeof a.previousValues === 'object' ? a.previousValues : null;
      const nextObj = a.updatedValues && typeof a.updatedValues === 'object' ? a.updatedValues : null;
      const diffKeys = Array.from(
        new Set([
          ...(a.changedFields || []),
          ...Object.keys(prevObj || {}),
          ...Object.keys(nextObj || {}),
        ])
      );

      const diffHtml = diffKeys.length
        ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Before</th>
                  <th>After</th>
                </tr>
              </thead>
              <tbody>
                ${diffKeys
                  .map((key) => {
                    const beforeVal = prevObj ? prevObj[key] : undefined;
                    const afterVal = nextObj ? nextObj[key] : undefined;
                    const isChanged = JSON.stringify(beforeVal) !== JSON.stringify(afterVal);
                    return `
                      <tr>
                        <td><strong>${escapeHtml(key)}</strong></td>
                        <td>${prevObj ? formatDiffCell(beforeVal) : '<span style="color:var(--text-faint);">Not supplied</span>'}</td>
                        <td style="${isChanged ? 'background:var(--accent-soft);' : ''}">${nextObj ? formatDiffCell(afterVal) : '<span style="color:var(--text-faint);">Not supplied</span>'}</td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        : `<p style="margin:0;color:var(--text-muted);">Before/after field values were not supplied by this event source.</p>`;

      const wrap = document.createElement('div');
      wrap.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <span class="badge">${escapeHtml(a.storeName)}</span>
          <span class="badge badge--active">${escapeHtml(a.category)} • ${escapeHtml(a.action)}</span>
          <span class="badge ${a.actorType === 'unknown' ? 'badge--warn' : 'badge--info'}">${escapeHtml(a.actorName)}</span>
        </div>
        <p style="margin:0 0 12px;">${escapeHtml(a.description)}</p>

        <div class="form-grid" style="margin-bottom:14px;background:var(--surface-subtle);padding:12px;border-radius:8px;border:1px solid var(--border);">
          <div><strong>Event Time (IST):</strong><br/><span>${escapeHtml(a.eventTimestampIst)}</span></div>
          <div><strong>Event Time (UTC):</strong><br/><span class="mono">${escapeHtml(a.eventTimestampUtc)}</span></div>
          <div><strong>Resource ID:</strong><br/><span class="mono">${escapeHtml(a.resourceId)}</span></div>
          <div><strong>Source &amp; Delay:</strong><br/><span>${escapeHtml(formatSource(a.source))} (${a.ingestionDelayMs} ms)</span></div>
        </div>

        <div style="margin-bottom:14px;padding:10px 12px;border-left:3px solid var(--warn);background:var(--warn-soft);border-radius:6px;font-size:0.84rem;">
          <strong>Attribution &amp; Diff Note:</strong> ${escapeHtml(a.attributionNote || 'Captured from event payload.')}
        </div>

        <div>
          <div style="font-weight:600;margin-bottom:8px;">Field-Level Changes</div>
          ${diffHtml}
        </div>
      `;
      openModal(`Audit Event — ${a.resourceName}`, wrap);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openConnectStoreModal() {
    const form = document.createElement('form');
    form.className = 'form-grid';
    form.innerHTML = `
      <div class="field field--full">
        <label>Store Display Name</label>
        <input name="storeName" class="input" required placeholder="e.g. Tokyo Pop-up Store" />
      </div>
      <div class="field field--full">
        <label>Shopify Domain *</label>
        <input name="shopDomain" class="input mono" required placeholder="tokyo-popup.myshopify.com" />
      </div>
      <div class="field field--full">
        <label>Admin API Access Token (Optional for sandbox; AES-256-GCM encrypted at rest)</label>
        <input name="accessToken" class="input mono" type="password" placeholder="shpat_..." />
      </div>
      <div class="field field--full" style="display:flex;justify-content:flex-end;margin-top:6px;">
        <button class="btn btn--primary" type="submit">Register Store Tenant</button>
      </div>
    `;

    const close = openModal('Connect Shopify Store', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      try {
        await api.connectStore({
          storeName: fd.get('storeName'),
          shopDomain: fd.get('shopDomain'),
          accessToken: fd.get('accessToken'),
        });
        showToast('Store registered in multi-store registry!');
        close();
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function runSimulation(kind) {
    try {
      const now = Date.now();
      let req;
      if (kind === 'product-unknown') {
        req = {
          topic: 'products/update',
          shopDomain: state.stores[0]?.shopDomain || 'sandbox-atelier.myshopify.com',
          payload: {
            id: 8101001,
            admin_graphql_api_id: 'gid://shopify/Product/8101001',
            title: 'Merino Travel Crewneck',
            status: 'active',
            variants: [{ price: (125 + Math.floor(Math.random() * 15)).toFixed(2), inventory_quantity: 38 }],
            updated_at: new Date(now).toISOString(),
          },
        };
      } else if (kind === 'collection-staff') {
        req = {
          topic: 'collections/create',
          shopDomain: state.stores[1]?.shopDomain || 'kanso-home-eu.myshopify.com',
          payload: {
            id: Math.floor(4400000 + Math.random() * 9000),
            title: 'Spring Linen Edit',
            updated_at: new Date(now).toISOString(),
            _actor: { id: 'gid://shopify/StaffMember/4102', name: 'Rohan Kulkarni', type: 'staff' },
            _source: 'shopify_events_api',
          },
        };
      } else if (kind === 'discount-app') {
        req = {
          topic: 'discounts/activate',
          shopDomain: state.stores[2]?.shopDomain || 'solstice-outlet.myshopify.com',
          payload: {
            id: Math.floor(550000 + Math.random() * 9000),
            code: 'FLASH15',
            status: 'ACTIVE',
            updated_at: new Date(now).toISOString(),
            _actor: { id: 'app_promo_engine', name: 'FlashPromo App', type: 'app' },
          },
        };
      } else if (kind === 'theme-deploy') {
        req = {
          kind: 'theme-deploy',
          payload: {
            shopDomain: state.stores[0]?.shopDomain || 'sandbox-atelier.myshopify.com',
            themeId: 'theme_14029910',
            themeName: 'Dawn Custom v4.13',
            commit: Math.random().toString(16).slice(2, 9),
            previousCommit: '8c4e21b',
            branch: 'main',
            author: 'Meera Nair',
            filesChanged: ['sections/multipurpose-listing.liquid', 'assets/multipurpose-listing.css'],
            deployedAt: new Date(now).toISOString(),
          },
        };
      } else if (kind === 'late-event') {
        req = {
          topic: 'products/update',
          shopDomain: state.stores[1]?.shopDomain || 'kanso-home-eu.myshopify.com',
          payload: {
            id: 8101044,
            admin_graphql_api_id: 'gid://shopify/Product/8101044',
            title: 'Stoneware Pour-Over Carafe (Delayed Retry)',
            status: 'active',
            updated_at: new Date(now - 5 * 60_000).toISOString(),
          },
        };
      } else if (kind === 'off-hours') {
        req = {
          topic: 'discounts/update',
          shopDomain: state.stores[0]?.shopDomain || 'sandbox-atelier.myshopify.com',
          payload: {
            id: 551902,
            code: 'MIDNIGHT30',
            status: 'ACTIVE',
            _forceOutsideWindow: true,
            updated_at: new Date(now).toISOString(),
          },
        };
      } else if (kind === 'duplicate-test') {
        const deliveryId = state.lastDuplicateId || `dup_test_${Date.now()}`;
        state.lastDuplicateId = deliveryId;
        req = {
          topic: 'products/update',
          deliveryId,
          shopDomain: state.stores[0]?.shopDomain || 'sandbox-atelier.myshopify.com',
          payload: {
            id: 8101002,
            admin_graphql_api_id: 'gid://shopify/Product/8101002',
            title: 'Brushed Brass Desk Lamp',
            status: 'active',
            updated_at: new Date(now).toISOString(),
          },
        };
        const first = await api.simulateWebhook(req);
        const second = await api.simulateWebhook(req);
        showToast(
          `1st delivery: ${first.status} | 2nd identical delivery: ${second.status} (idempotent!)`
        );
        await refreshAll();
        return;
      }

      const res = await api.simulateWebhook(req);
      showToast(`HMAC Verified & Ingested (${res.status}): ${res.activity?.resourceName || res.deliveryId}`);
      await refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  const bindFilter = (selector, key) => {
    container.querySelector(selector)?.addEventListener('change', (e) => {
      state.filters[key] = e.target.value;
      state.filters.offset = 0;
      refreshAll();
    });
  };

  bindFilter('#f-store', 'storeId');
  bindFilter('#f-category', 'category');
  bindFilter('#f-action', 'action');
  bindFilter('#f-actor', 'actorType');
  bindFilter('#f-from', 'from');
  bindFilter('#f-to', 'to');

  let searchTimer = null;
  container.querySelector('#f-search')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.search = e.target.value;
      state.filters.offset = 0;
      refreshAll();
    }, 220);
  });

  container.querySelector('#p3-prev')?.addEventListener('click', () => {
    state.filters.offset = Math.max(0, state.filters.offset - state.filters.limit);
    refreshAll();
  });

  container.querySelector('#p3-next')?.addEventListener('click', () => {
    state.filters.offset += state.filters.limit;
    refreshAll();
  });

  async function openDeliveriesModal() {
    try {
      const { deliveries } = await api.getWebhookDeliveries(25);
      const wrap = document.createElement('div');
      wrap.innerHTML = `
        <p style="margin-top:0;color:var(--text-muted);">
          Recent HMAC-verified webhook deliveries and dead-letter queue (DLQ) records.
        </p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Time (IST)</th><th>Topic / Store</th><th>Status</th><th>Retries</th><th>Action</th></tr>
            </thead>
            <tbody>
              ${
                deliveries.length
                  ? deliveries
                      .map(
                        (d) => `
                  <tr>
                    <td class="mono">${escapeHtml(d.receivedAtIst)}</td>
                    <td><strong>${escapeHtml(d.topic)}</strong><div class="mono">${escapeHtml(d.shopDomain)}</div></td>
                    <td><span class="badge ${d.processingStatus === 'dead_letter' ? 'badge--danger' : 'badge--active'}">${escapeHtml(d.processingStatus)}</span></td>
                    <td>${d.retryCount}</td>
                    <td><button type="button" class="btn btn--sm dlq-retry-btn" data-id="${escapeHtml(d.id)}">Retry</button></td>
                  </tr>
                `
                      )
                      .join('')
                  : '<tr><td colspan="5">No webhook deliveries recorded yet. Trigger a simulation above.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      `;
      const close = openModal('Webhook Delivery Log & Dead-Letter Queue', wrap);
      wrap.querySelectorAll('.dlq-retry-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const res = await api.retryWebhookDelivery(btn.dataset.id);
          showToast(`Delivery retry #${res.delivery.retryCount} recorded.`);
          close();
          openDeliveriesModal();
        });
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openRetentionModal() {
    const form = document.createElement('form');
    form.className = 'form-grid';
    form.innerHTML = `
      <div class="field field--full">
        <label>Retention Window (Days — records older than this are purged)</label>
        <input name="retentionDays" type="number" min="1" max="3650" class="input" value="90" required />
      </div>
      <div class="field field--full" style="display:flex;justify-content:flex-end;">
        <button class="btn btn--primary" type="submit">Run Retention Purge</button>
      </div>
    `;
    const close = openModal('Data Retention Policy (Section 3.9)', form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const days = Number(new FormData(form).get('retentionDays'));
        const res = await api.purgeActivities(days);
        showToast(`Retention purge complete: removed ${res.deletedCount} record(s) older than ${res.retentionDays} days.`);
        close();
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function openAlertsModal() {
    try {
      const effectiveStoreFilter = state.tenantScope === 'all' ? state.filters.storeId : state.tenantScope;
      const { alerts } = await api.getAlerts(effectiveStoreFilter, state.tenantScope);
      const wrap = document.createElement('div');
      wrap.innerHTML = `
        <p style="margin-top:0;color:var(--text-muted);">
          Automated Slack &amp; Email alert dispatches for high-risk changes (<code>deleted</code>, <code>off-hours</code>, <code>themes/deployed</code>, <code>discounts</code>). Set <code>SLACK_WEBHOOK_URL</code> in <code>.env</code> for live Slack delivery.
        </p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Time (IST)</th><th>Severity &amp; Rule</th><th>Store / Resource</th><th>Channel &amp; Status</th></tr>
            </thead>
            <tbody>
              ${
                alerts.length
                  ? alerts
                      .map(
                        (al) => `
                  <tr>
                    <td class="mono">${escapeHtml(al.createdAtIst)}</td>
                    <td>
                      <span class="badge ${al.severity === 'critical' ? 'badge--danger' : al.severity === 'high' ? 'badge--warn' : 'badge--info'}">${escapeHtml(al.severity.toUpperCase())}</span>
                      <div style="margin-top:3px;"><strong>${escapeHtml(al.ruleMatched)}</strong></div>
                    </td>
                    <td>
                      <strong>${escapeHtml(al.storeName)}</strong>
                      <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(al.resourceName)} (${escapeHtml(al.category)}/${escapeHtml(al.action)})</div>
                    </td>
                    <td>
                      <span class="badge">${escapeHtml(al.channel.toUpperCase())}</span>
                      <span class="badge badge--active">${escapeHtml(al.deliveryStatus)}</span>
                      <div class="mono" style="color:var(--text-faint);margin-top:2px;">${escapeHtml(al.recipient)}</div>
                    </td>
                  </tr>
                `
                      )
                      .join('')
                  : '<tr><td colspan="4">No high-risk alerts triggered yet. Try "Simulate Off-Hours Change" or "Simulate Git/CI Theme Deploy".</td></tr>'
              }
            </tbody>
          </table>
        </div>
      `;
      openModal('High-Risk Slack & Email Alerts', wrap);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openSimulatorModal() {
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <p style="margin-top:0;color:var(--text-muted);">
        Trigger HMAC-signed test events through the real SHA-256 signature verification, deduplication, and IST normalization pipeline.
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
        <button class="btn sim-btn" data-sim="product-unknown" type="button">Product Update (Unknown Actor)</button>
        <button class="btn sim-btn" data-sim="collection-staff" type="button">Collection Create (Staff)</button>
        <button class="btn sim-btn" data-sim="discount-app" type="button">Discount Activated (App)</button>
        <button class="btn sim-btn" data-sim="theme-deploy" type="button">Git/CI Theme Deploy</button>
        <button class="btn sim-btn" data-sim="late-event" type="button">Delayed Out-of-Order Event</button>
        <button class="btn sim-btn" data-sim="off-hours" type="button">Off-Hours Change</button>
        <button class="btn sim-btn" data-sim="duplicate-test" type="button">Idempotency (Duplicate Delivery)</button>
      </div>
    `;
    const close = openModal('Webhook & CI/CD Event Simulator', wrap);
    wrap.querySelectorAll('.sim-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        close();
        await runSimulation(btn.dataset.sim);
      });
    });
  }

  container.querySelector('#p3-tenant-scope')?.addEventListener('change', (e) => {
    state.tenantScope = e.target.value;
    state.filters.offset = 0;
    refreshAll();
  });
  container.querySelector('#p3-simulate-btn')?.addEventListener('click', openSimulatorModal);
  container.querySelector('#p3-alerts-btn')?.addEventListener('click', openAlertsModal);
  container.querySelector('#p3-deliveries-btn')?.addEventListener('click', openDeliveriesModal);
  container.querySelector('#p3-retention-btn')?.addEventListener('click', openRetentionModal);
  container.querySelector('#p3-connect-store')?.addEventListener('click', openConnectStoreModal);

  subscribeActivities(() => {
    refreshAll();
  });

  await refreshAll();
}
