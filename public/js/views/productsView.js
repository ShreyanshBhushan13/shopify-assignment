import { api } from '../api.js';

export async function renderProductsView(container, ctx) {
  const { escapeHtml, openModal, showToast } = ctx;

  const state = {
    status: 'ALL',
    search: '',
    after: null,
    pageInfo: { hasNextPage: false, endCursor: null },
    products: [],
    mode: 'sandbox',
    apiVersion: '2025-01',
    selectedIds: new Set(),
  };

  container.innerHTML = `
    <div class="panel-header">
      <div>
        <h2>Part 2 — Shopify Product &amp; Inventory Management</h2>
        <p>Manage Shopify products, variant pricing, and location inventory.</p>
      </div>
      <div class="btn-group">
        <button id="p2-bulk-btn" class="btn" type="button" disabled>Bulk Edit (0)</button>
        <button id="p2-create-btn" class="btn btn--primary" type="button">+ Create Product</button>
      </div>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="toolbar__group">
          <div class="btn-group" role="group" aria-label="Status filter">
            <button class="btn btn--sm p2-status-btn btn--primary" data-status="ALL" type="button">All</button>
            <button class="btn btn--sm p2-status-btn" data-status="ACTIVE" type="button">Active</button>
            <button class="btn btn--sm p2-status-btn" data-status="DRAFT" type="button">Draft</button>
            <button class="btn btn--sm p2-status-btn" data-status="ARCHIVED" type="button">Archived</button>
          </div>
          <input id="p2-search" class="input" style="width:240px;" type="search" placeholder="Search title, vendor, tag..." />
        </div>

        <div class="toolbar__group">
          <button id="p2-refresh-btn" class="btn btn--sm" type="button">Refresh</button>
          <button id="p2-reset-page" class="btn btn--sm" type="button">First Page</button>
          <button id="p2-next-page" class="btn btn--sm" type="button" disabled>Next Page &rarr;</button>
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:34px;"></th>
              <th>Product</th>
              <th>Status</th>
              <th>Vendor / Type</th>
              <th>Primary Variant &amp; Price</th>
              <th>Inventory &amp; Location</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="p2-tbody">
            <tr><td colspan="7">Loading products...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  function updateBulkBtn() {
    const bulkBtn = container.querySelector('#p2-bulk-btn');
    if (!bulkBtn) return;
    const count = state.selectedIds.size;
    bulkBtn.disabled = count === 0;
    bulkBtn.textContent = `Bulk Edit (${count})`;
  }

  async function loadProducts() {
    const tbody = container.querySelector('#p2-tbody');
    try {
      const res = await api.getProducts({
        limit: 5,
        after: state.after,
        status: state.status,
        search: state.search,
      });
      state.products = res.products || [];
      state.pageInfo = res.pageInfo || { hasNextPage: false, endCursor: null };
      state.mode = res.mode;
      state.apiVersion = res.apiVersion;

      container.querySelector('#p2-next-page').disabled = !state.pageInfo.hasNextPage;

      if (!state.products.length) {
        tbody.innerHTML = '<tr><td colspan="7">No products match your filter.</td></tr>';
        return;
      }

      tbody.innerHTML = state.products
        .map((p) => {
          const v = p.variants?.[0] || {};
          const statusClass =
            p.status === 'ACTIVE' ? 'badge--active' : p.status === 'DRAFT' ? 'badge--warn' : 'badge';
          const shortId = p.id.split('/').pop();
          const checked = state.selectedIds.has(p.id) ? 'checked' : '';
          return `
            <tr>
              <td><input type="checkbox" class="p2-row-chk" data-id="${escapeHtml(p.id)}" ${checked} aria-label="Select ${escapeHtml(p.title)}" /></td>
              <td>
                <div style="display:flex;align-items:center;gap:10px;">
                  ${
                    p.imageUrl
                      ? `<img src="${escapeHtml(p.imageUrl)}" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:6px;flex-shrink:0;" />`
                      : `<div style="width:40px;height:40px;border-radius:6px;background:var(--surface-subtle);border:1px solid var(--border);"></div>`
                  }
                  <div>
                    <strong>${escapeHtml(p.title)}</strong>
                    <div class="mono" style="color:var(--text-faint);">ID #${escapeHtml(shortId)}</div>
                  </div>
                </div>
              </td>
              <td><span class="badge ${statusClass}">${escapeHtml(p.status)}</span></td>
              <td>
                <div>${escapeHtml(p.vendor || '—')}</div>
                <div style="font-size:0.78rem;color:var(--text-faint);">${escapeHtml(p.productType || 'General')}</div>
              </td>
              <td>
                <strong>\$${escapeHtml(v.price ?? '0.00')}</strong>
                ${v.compareAtPrice ? `<s style="color:var(--text-faint);margin-left:4px;">\$${escapeHtml(v.compareAtPrice)}</s>` : ''}
                <div class="mono" style="color:var(--text-faint);">SKU: ${escapeHtml(v.sku || '—')}</div>
              </td>
              <td>
                <div><strong>${escapeHtml(v.inventoryQuantity ?? 0)}</strong> in stock</div>
                <div class="mono" style="color:var(--text-faint);">${escapeHtml(v.locationId?.split('/').pop() || 'Default')}</div>
              </td>
              <td>
                <button class="btn btn--sm p2-edit-btn" data-id="${escapeHtml(p.id)}" type="button">Edit / Stock</button>
              </td>
            </tr>
          `;
        })
        .join('');

      tbody.querySelectorAll('.p2-row-chk').forEach((chk) => {
        chk.addEventListener('change', () => {
          if (chk.checked) state.selectedIds.add(chk.dataset.id);
          else state.selectedIds.delete(chk.dataset.id);
          updateBulkBtn();
        });
      });

      tbody.querySelectorAll('.p2-edit-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const prod = state.products.find((item) => item.id === btn.dataset.id);
          if (prod) openProductForm(prod);
        });
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7">Error loading products: ${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function openProductForm(existing = null) {
    const isEdit = Boolean(existing);
    const v = existing?.variants?.[0] || {};
    const form = document.createElement('form');
    form.className = 'form-grid';
    form.innerHTML = `
      <div class="field field--full">
        <label>Title *</label>
        <input name="title" class="input" required value="${escapeHtml(existing?.title || 'Handwoven Cashmere Throw')}" />
      </div>
      <div class="field field--full">
        <label>Description</label>
        <textarea name="description" class="textarea" rows="2">${escapeHtml(existing?.description || 'Lightweight brushed Mongolian cashmere throw blanket with hand-twisted fringe.')}</textarea>
      </div>
      <div class="field">
        <label>Vendor</label>
        <input name="vendor" class="input" value="${escapeHtml(existing?.vendor || 'Atelier Nord')}" />
      </div>
      <div class="field">
        <label>Product Type</label>
        <input name="productType" class="input" value="${escapeHtml(existing?.productType || 'Apparel')}" />
      </div>
      <div class="field">
        <label>Status</label>
        <select name="status" class="select">
          <option value="ACTIVE" ${existing?.status === 'ACTIVE' ? 'selected' : ''}>ACTIVE</option>
          <option value="DRAFT" ${existing?.status === 'DRAFT' ? 'selected' : ''}>DRAFT</option>
          <option value="ARCHIVED" ${existing?.status === 'ARCHIVED' ? 'selected' : ''}>ARCHIVED</option>
        </select>
      </div>
      <div class="field">
        <label>Tags (comma-separated)</label>
        <input name="tags" class="input" value="${escapeHtml((existing?.tags || []).join(', '))}" />
      </div>
      <div class="field">
        <label>Variant Price (\$)</label>
        <input name="price" class="input" type="number" step="0.01" min="0" value="${escapeHtml(v.price ?? '49.00')}" />
      </div>
      <div class="field">
        <label>Compare-At Price (\$)</label>
        <input name="compareAtPrice" class="input" type="number" step="0.01" min="0" value="${escapeHtml(v.compareAtPrice ?? '')}" />
      </div>
      <div class="field">
        <label>Inventory Quantity (via InventoryItem API)</label>
        <input name="inventoryQuantity" class="input" type="number" step="1" min="0" value="${escapeHtml(v.inventoryQuantity ?? 10)}" />
      </div>
      <div class="field">
        <label>Location ID (optional in Live Mode)</label>
        <input name="locationId" class="input mono" placeholder="Auto-discovered active location" value="${escapeHtml(v.locationId || '')}" />
      </div>
      <div class="field field--full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
        <button type="submit" class="btn btn--primary">${isEdit ? 'Save via GraphQL Mutations' : 'Create Product & Set Inventory'}</button>
      </div>
    `;

    const close = openModal(isEdit ? `Edit Product — ${existing.title}` : 'Create Shopify Product', form);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = {
        title: fd.get('title'),
        description: fd.get('description'),
        vendor: fd.get('vendor'),
        productType: fd.get('productType'),
        status: fd.get('status'),
        tags: fd.get('tags'),
        price: Number(fd.get('price')),
        compareAtPrice: fd.get('compareAtPrice') ? Number(fd.get('compareAtPrice')) : null,
        inventoryQuantity: Number(fd.get('inventoryQuantity')),
        locationId: fd.get('locationId'),
      };

      try {
        if (isEdit) {
          await api.updateProduct(existing.id, payload);
          showToast('Product updated + audit log recorded!');
        } else {
          await api.createProduct(payload);
          showToast('Product created with inventory + audit log recorded!');
        }
        close();
        await loadProducts();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  container.querySelectorAll('.p2-status-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.status = btn.dataset.status;
      state.after = null;
      container.querySelectorAll('.p2-status-btn').forEach((b) => b.classList.toggle('btn--primary', b === btn));
      loadProducts();
    });
  });

  let searchTimer = null;
  container.querySelector('#p2-search')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = e.target.value;
      state.after = null;
      loadProducts();
    }, 220);
  });

  container.querySelector('#p2-next-page')?.addEventListener('click', () => {
    if (state.pageInfo.endCursor) {
      state.after = state.pageInfo.endCursor;
      loadProducts();
    }
  });

  container.querySelector('#p2-reset-page')?.addEventListener('click', () => {
    state.after = null;
    loadProducts();
  });

  container.querySelector('#p2-refresh-btn')?.addEventListener('click', () => loadProducts());

  container.querySelector('#p2-create-btn')?.addEventListener('click', () => openProductForm(null));

  container.querySelector('#p2-bulk-btn')?.addEventListener('click', () => {
    if (!state.selectedIds.size) return;
    const form = document.createElement('form');
    form.className = 'form-grid';
    form.innerHTML = `
      <div class="field field--full">
        <p style="margin:0;color:var(--text-muted);">Leave any field blank to keep its current value across <strong>${state.selectedIds.size}</strong> selected product(s).</p>
      </div>
      <div class="field">
        <label>Set Status</label>
        <select name="status" class="select">
          <option value="">— Unchanged —</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="DRAFT">DRAFT</option>
          <option value="ARCHIVED">ARCHIVED</option>
        </select>
      </div>
      <div class="field">
        <label>Set Price (\$)</label>
        <input name="price" class="input" type="number" step="0.01" min="0" placeholder="Leave blank to skip" />
      </div>
      <div class="field field--full">
        <label>Set Inventory Quantity</label>
        <input name="inventoryQuantity" class="input" type="number" step="1" min="0" placeholder="Leave blank to skip" />
      </div>
      <div class="field field--full" style="display:flex;justify-content:flex-end;margin-top:6px;">
        <button type="submit" class="btn btn--primary">Apply Bulk Update</button>
      </div>
    `;
    const close = openModal(`Bulk Edit (${state.selectedIds.size} selected)`, form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = { ids: [...state.selectedIds] };
      if (fd.get('status')) payload.status = fd.get('status');
      if (fd.get('price') !== '') payload.price = Number(fd.get('price'));
      if (fd.get('inventoryQuantity') !== '') payload.inventoryQuantity = Number(fd.get('inventoryQuantity'));
      if (!payload.status && payload.price === undefined && payload.inventoryQuantity === undefined) {
        showToast('Choose at least one field to update.', 'error');
        return;
      }
      try {
        const res = await api.bulkUpdateProducts(payload);
        state.selectedIds.clear();
        updateBulkBtn();
        close();
        showToast(`Bulk updated ${res.updatedCount} product(s) + recorded audit logs.`);
        await loadProducts();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  await loadProducts();
}
