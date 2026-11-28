async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();

  if (!response.ok) {
    const msg = typeof data === 'object' && data?.error ? data.error : `Request failed (${response.status})`;
    const err = new Error(msg);
    err.status = response.status;
    err.details = data?.details;
    throw err;
  }

  return data;
}

export const api = {
  getHealth: () => requestJson('/api/health'),

  // Part 2: Products & GraphQL
  getProducts: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.after) qs.set('after', params.after);
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    return requestJson(`/api/products?${qs.toString()}`);
  },
  createProduct: (payload) =>
    requestJson('/api/products', { method: 'POST', body: JSON.stringify(payload) }),
  bulkUpdateProducts: (payload) =>
    requestJson('/api/products/bulk', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id, payload) =>
    requestJson(`/api/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  getGraphqlReference: () => requestJson('/api/products/graphql-reference'),

  // Part 3: Multi-store & Activities
  getStores: () => requestJson('/api/stores'),
  connectStore: (payload) =>
    requestJson('/api/stores/connect', { method: 'POST', body: JSON.stringify(payload) }),
  getActivities: (params = {}, tenantScope = 'all') => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return requestJson(`/api/activities?${qs.toString()}`, {
      headers: { 'X-Tenant-Scope': tenantScope },
    });
  },
  getActivityById: (id, tenantScope = 'all') =>
    requestJson(`/api/activities/${encodeURIComponent(id)}`, {
      headers: { 'X-Tenant-Scope': tenantScope },
    }),
  getActivitySummary: (storeId = 'all', tenantScope = 'all') =>
    requestJson(`/api/activities/summary?storeId=${encodeURIComponent(storeId)}`, {
      headers: { 'X-Tenant-Scope': tenantScope },
    }),
  getAlerts: (storeId = 'all', tenantScope = 'all') =>
    requestJson(`/api/activities/alerts?storeId=${encodeURIComponent(storeId)}`, {
      headers: { 'X-Tenant-Scope': tenantScope },
    }),
  getExportUrl: (params = {}, tenantScope = 'all') => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    qs.set('tenantScope', tenantScope);
    return `/api/activities/export?${qs.toString()}`;
  },
  getWebhookDeliveries: (limit = 25) =>
    requestJson(`/api/webhooks/deliveries?limit=${encodeURIComponent(limit)}`),
  retryWebhookDelivery: (id) =>
    requestJson(`/api/webhooks/deliveries/${encodeURIComponent(id)}/retry`, { method: 'POST' }),
  purgeActivities: (retentionDays) =>
    requestJson('/api/activities/retention/purge', {
      method: 'POST',
      body: JSON.stringify({ retentionDays }),
    }),
  simulateWebhook: (payload) =>
    requestJson('/api/webhooks/simulate', { method: 'POST', body: JSON.stringify(payload) }),
};
