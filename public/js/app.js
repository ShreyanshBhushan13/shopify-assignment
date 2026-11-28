import { api } from './api.js';
import { renderStorefrontStudio } from './views/storefrontView.js';
import { renderProductsView } from './views/productsView.js';
import { renderAuditLogsView } from './views/auditLogsView.js';
import { renderArchitectureView } from './views/overviewView.js';

const state = {
  activeTab: 'storefront',
  health: null,
  onNewActivityCallbacks: new Set(),
};

export function showToast(message, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast--error' : ''}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

export function openModal(title, bodyNode) {
  const root = document.getElementById('modal-root');
  if (!root) return () => {};
  root.innerHTML = '';

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  const header = document.createElement('div');
  header.className = 'modal__header';
  const h3 = document.createElement('h3');
  h3.textContent = title;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn--sm';
  closeBtn.textContent = 'Close';
  header.append(h3, closeBtn);

  modal.append(header, bodyNode);
  backdrop.appendChild(modal);
  root.appendChild(backdrop);

  const close = () => {
    root.innerHTML = '';
  };
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  return close;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  const saved = localStorage.getItem('shopify-workbench-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);

  btn?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('shopify-workbench-theme', next);
  });
}

function initTabs() {
  const tabs = document.querySelectorAll('.nav-tab[data-tab]');
  const panels = {
    storefront: document.getElementById('tab-storefront'),
    products: document.getElementById('tab-products'),
    audit: document.getElementById('tab-audit'),
    architecture: document.getElementById('tab-architecture'),
  };

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      state.activeTab = target;
      tabs.forEach((t) => t.classList.toggle('is-active', t === tab));
      Object.entries(panels).forEach(([k, el]) => {
        el?.classList.toggle('is-active', k === target);
      });
    });
  });
}

function connectSse() {
  const ssePill = document.getElementById('sse-pill');
  if (!('EventSource' in window)) return;

  const es = new EventSource('/api/activities/stream');
  es.addEventListener('connected', () => {
    if (ssePill) {
      ssePill.textContent = 'SSE: Live';
      ssePill.className = 'status-pill status-pill--live';
    }
  });
  es.addEventListener('activity', (event) => {
    try {
      const activity = JSON.parse(event.data);
      state.onNewActivityCallbacks.forEach((cb) => cb(activity));
    } catch {
      // ignore malformed SSE frame
    }
  });
  es.onerror = () => {
    if (ssePill) {
      ssePill.textContent = 'SSE: Reconnecting';
      ssePill.className = 'status-pill status-pill--muted';
    }
  };

  window.addEventListener('beforeunload', () => es.close());
  window.addEventListener('pagehide', () => es.close());
}

async function bootstrap() {
  initThemeToggle();
  initTabs();

  const pill = document.getElementById('connection-pill');
  const pillText = document.getElementById('connection-pill-text');

  try {
    state.health = await api.getHealth();
    if (pill && pillText) {
      const isLive = state.health.mode === 'live';
      pill.className = `status-pill ${isLive ? 'status-pill--live' : 'status-pill--sandbox'}`;
      pillText.textContent = isLive
        ? `Live Store (${state.health.storeDomain})`
        : `Sandbox Store (${state.health.apiVersion})`;
    }
  } catch {
    if (pill && pillText) {
      pill.className = 'status-pill status-pill--muted';
      pillText.textContent = 'Frontend Offline Fallback';
    }
  }

  const ctx = {
    showToast,
    openModal,
    escapeHtml,
    getHealth: () => state.health,
    subscribeActivities: (cb) => state.onNewActivityCallbacks.add(cb),
  };

  await Promise.all([
    renderStorefrontStudio(document.getElementById('tab-storefront'), ctx),
    renderProductsView(document.getElementById('tab-products'), ctx),
    renderAuditLogsView(document.getElementById('tab-audit'), ctx),
    renderArchitectureView(document.getElementById('tab-architecture'), ctx),
  ]);

  connectSse();
}

bootstrap();
