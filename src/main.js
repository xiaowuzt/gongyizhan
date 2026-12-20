import './styles.css';
import {
  createElement,
  LayoutGrid,
  Table2,
  Search,
  X,
  Copy,
  Check,
  ExternalLink,
  Send,
  CalendarCheck2,
  AlertTriangle,
  Sparkles,
  Link2,
  RotateCcw,
  Settings2,
  RefreshCw,
  PlusCircle,
} from 'lucide';
import { SITES as FALLBACK_SITES, VERIFIED_DATE as FALLBACK_DATE } from './data.js';
import { fetchPublicCatalog, isSupabaseConfigured } from './supabase.js';

const state = {
  sites: FALLBACK_SITES,
  verifiedDate: FALLBACK_DATE,
  dataSource: isSupabaseConfigured ? 'loading' : 'local',
  loadError: null,
  view: 'cards',
  filter: 'all',
  sort: 'default',
  query: '',
  copiedKey: null,
};

let toastTimer = null;
let copyResetTimer = null;

function iconSvg(iconDef, size = 15, strokeWidth = 2) {
  const el = createElement(iconDef, {
    width: size,
    height: size,
    'stroke-width': strokeWidth,
    'aria-hidden': 'true',
  });
  return el.outerHTML;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  const toastEl = document.getElementById('toast');
  if (!toastEl) return;
  toastEl.innerHTML = `${iconSvg(Check, 15, 2.2)}<span>${escapeHtml(message)}</span>`;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 2000);
}

async function copyText(text, key, toastMessage) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    state.copiedKey = key;
    renderContentOnly();
    showToast(toastMessage);
    clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      state.copiedKey = null;
      renderContentOnly();
    }, 1800);
  } catch {
    showToast('复制失败，请手动复制链接');
  }
}

function getFilteredSites() {
  const q = state.query.trim().toLowerCase();

  let list = state.sites.filter((site) => {
    if (state.filter === 'checkin' && !site.hasCheckin) return false;
    if (state.filter === 'has-concurrency' && site.concurrencyValue === null) return false;
    if (state.filter === 'paused' && site.status !== 'paused') return false;
    if (state.filter === 'image' && site.category !== 'image') return false;

    if (!q) return true;
    const haystack = [
      site.name,
      site.subtitle,
      site.signupBonus,
      site.dailyCheckin,
      site.inviteReward,
      site.concurrency,
      ...(site.links || []).map((l) => `${l.label} ${l.url}`),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  if (state.sort === 'checkin') {
    list = [...list].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'paused' ? 1 : -1;
      return b.checkinScore - a.checkinScore;
    });
  } else if (state.sort === 'concurrency') {
    list = [...list].sort((a, b) => (b.concurrencyValue ?? -1) - (a.concurrencyValue ?? -1));
  } else if (state.sort === 'name') {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }

  return list;
}

function getFilterCounts() {
  return {
    all: state.sites.length,
    checkin: state.sites.filter((s) => s.hasCheckin).length,
    'has-concurrency': state.sites.filter((s) => s.concurrencyValue !== null).length,
    image: state.sites.filter((s) => s.category === 'image').length,
    paused: state.sites.filter((s) => s.status === 'paused').length,
  };
}

function renderBadges(site) {
  const badges = [];
  if (site.status === 'paused') {
    badges.push(`<span class="pill pill-paused">${iconSvg(AlertTriangle, 11, 2.2)}拉闸中</span>`);
  } else {
    badges.push(`<span class="pill pill-active">可用</span>`);
  }
  if (site.category === 'image') {
    badges.push(`<span class="pill pill-image">${iconSvg(Sparkles, 11, 2.2)}生图</span>`);
  }
  if ((site.links || []).some((l) => l.channel === 'telegram')) {
    badges.push(`<span class="pill pill-tg">${iconSvg(Send, 11, 2.2)}TG</span>`);
  }
  return badges.join('');
}

function renderCard(site) {
  const isPaused = site.status === 'paused';
  const links = site.links || [];
  const showLinkLabel = links.length > 1 || (links[0] && links[0].label !== '邀请链接');

  const linksHtml = links
    .map((link, idx) => {
      const copyKey = `${site.id}-${idx}`;
      const isCopied = state.copiedKey === copyKey;
      const isTg = link.channel === 'telegram';
      return `
        <div class="link-row">
          <div class="link-meta">
            ${showLinkLabel ? `<span class="link-label">${escapeHtml(link.label)}</span>` : ''}
            <a class="link-url" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(link.url)}">${escapeHtml(link.url)}</a>
          </div>
          <div class="link-actions">
            <button
              type="button"
              class="btn btn-icon-sm ${isCopied ? 'is-copied' : ''}"
              data-copy-url="${escapeHtml(link.url)}"
              data-copy-key="${escapeHtml(copyKey)}"
              data-copy-label="${escapeHtml(site.name)}"
              title="复制链接"
              aria-label="复制 ${escapeHtml(site.name)} 链接"
            >
              ${iconSvg(isCopied ? Check : Copy, 14, 2)}
            </button>
            <a
              class="btn ${isTg ? 'btn-telegram' : 'btn-primary'}"
              href="${escapeHtml(link.url)}"
              target="_blank"
              rel="noopener noreferrer"
              style="height: 30px; padding: 0 10px; font-size: 12px;"
            >
              ${iconSvg(isTg ? Send : ExternalLink, 13, 2)}
              <span>${isTg ? '打开 TG' : '前往注册'}</span>
            </a>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <article class="site-card ${isPaused ? 'is-paused' : ''}">
      <div class="card-head">
        <div class="card-title-wrap">
          <div class="card-title-row">
            <h2 class="card-title">${escapeHtml(site.name)}</h2>
            ${renderBadges(site)}
          </div>
          ${site.subtitle && site.category !== 'image' ? `<p class="card-subtitle${isPaused ? ' is-warning' : ''}">${escapeHtml(site.subtitle)}</p>` : ''}
        </div>
        <span class="checkin-tag ${site.hasCheckin ? 'has-value' : ''}" title="每日签到">
          ${escapeHtml(site.checkinHighlight)}
        </span>
      </div>

      <div class="card-body">
        <dl class="spec-list">
          <dt class="spec-label">每日签到</dt>
          <dd class="spec-value ${site.hasCheckin ? 'is-strong' : 'is-muted'}">${escapeHtml(site.dailyCheckin)}</dd>

          <dt class="spec-label">注册送</dt>
          <dd class="spec-value ${site.signupBonus === '未标明' ? 'is-muted' : ''}">${escapeHtml(site.signupBonus)}</dd>

          <dt class="spec-label">邀请奖励</dt>
          <dd class="spec-value">${escapeHtml(site.inviteReward)}</dd>

          <dt class="spec-label">并发限制</dt>
          <dd class="spec-value ${site.concurrency.startsWith('未标明') ? 'is-muted' : ''}">${escapeHtml(site.concurrency)}</dd>
        </dl>
      </div>

      <div class="card-footer">
        ${linksHtml}
      </div>
    </article>
  `;
}

function renderTable(sites) {
  const rows = sites
    .map((site) => {
      const links = site.links || [];
      const linksHtml = links
        .map((link, idx) => {
          const copyKey = `tbl-${site.id}-${idx}`;
          const isCopied = state.copiedKey === copyKey;
          const isTg = link.channel === 'telegram';
          const shortLabel = links.length > 1 ? link.label : isTg ? 'TG 邀请' : '前往注册';
          return `
            <div class="table-link-item">
              <a
                class="btn ${isTg ? 'btn-telegram' : 'btn-primary'}"
                href="${escapeHtml(link.url)}"
                target="_blank"
                rel="noopener noreferrer"
                style="height: 28px; padding: 0 9px; font-size: 12px;"
              >
                ${iconSvg(isTg ? Send : ExternalLink, 12, 2)}
                <span>${escapeHtml(shortLabel)}</span>
              </a>
              <button
                type="button"
                class="btn btn-icon-sm ${isCopied ? 'is-copied' : ''}"
                style="width: 28px; height: 28px;"
                data-copy-url="${escapeHtml(link.url)}"
                data-copy-key="${escapeHtml(copyKey)}"
                data-copy-label="${escapeHtml(site.name)}"
                title="复制链接"
                aria-label="复制 ${escapeHtml(site.name)} 链接"
              >
                ${iconSvg(isCopied ? Check : Copy, 13, 2)}
              </button>
            </div>
          `;
        })
        .join('');

      return `
        <tr>
          <td style="min-width: 140px;">
            <div class="table-site-name">
              <span>${escapeHtml(site.name)}</span>
              ${renderBadges(site)}
            </div>
            ${site.subtitle && site.category !== 'image' ? `<div class="table-site-note${site.status === 'paused' ? ' is-warning' : ''}">${escapeHtml(site.subtitle)}</div>` : ''}
          </td>
          <td style="min-width: 150px;" class="${site.hasCheckin ? 'spec-value is-strong' : 'spec-value is-muted'}">${escapeHtml(site.dailyCheckin)}</td>
          <td style="min-width: 170px;">${escapeHtml(site.signupBonus)}</td>
          <td style="min-width: 210px;">${escapeHtml(site.inviteReward)}</td>
          <td style="min-width: 100px;">${escapeHtml(site.concurrency)}</td>
          <td style="min-width: 165px;">
            <div class="table-links">${linksHtml}</div>
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="table-wrap">
      <table class="compare-table">
        <thead>
          <tr>
            <th>站点</th>
            <th>每日签到</th>
            <th>注册送</th>
            <th>邀请奖励</th>
            <th>并发限制</th>
            <th>邀请入口</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function renderContentOnly() {
  const mount = document.getElementById('results-region');
  if (!mount) return;
  const filtered = getFilteredSites();

  const noticeHtml = state.loadError
    ? `
      <div class="sync-banner" role="alert">
        <div class="sync-banner-text">
          ${iconSvg(AlertTriangle, 14, 2)}
          <span>实时数据拉取失败，当前显示本地快照（${escapeHtml(state.loadError)}）</span>
        </div>
        <button type="button" class="btn" id="retry-sync-btn" style="height: 28px; font-size: 12px;">
          ${iconSvg(RefreshCw, 13, 2)}
          <span>重试</span>
        </button>
      </div>
    `
    : '';

  if (filtered.length === 0) {
    mount.innerHTML = `
      ${noticeHtml}
      <div class="empty-state">
        <div>${iconSvg(Search, 24, 1.8)}</div>
        <p>没有匹配的站点</p>
        <button type="button" class="btn" id="reset-filters-btn">
          ${iconSvg(RotateCcw, 14, 2)}
          <span>重置筛选</span>
        </button>
      </div>
    `;
    const resetBtn = document.getElementById('reset-filters-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state.filter = 'all';
        state.query = '';
        state.sort = 'default';
        renderApp();
      });
    }
    bindRetrySync();
    return;
  }

  const syncLabel =
    state.dataSource === 'loading'
      ? '同步实时数据中...'
      : state.dataSource === 'supabase'
        ? '实时数据已同步'
        : '';

  const metaHtml = `
    <div class="results-meta">
      <span>显示 ${filtered.length} / ${state.sites.length} 个站点</span>
      ${syncLabel ? `<span class="sync-meta">${escapeHtml(syncLabel)}</span>` : ''}
    </div>
  `;

  if (state.view === 'table') {
    mount.innerHTML = `${noticeHtml}${metaHtml}${renderTable(filtered)}`;
  } else {
    mount.innerHTML = `${noticeHtml}${metaHtml}<div class="card-grid">${filtered.map(renderCard).join('')}</div>`;
  }
  bindRetrySync();
}

function bindRetrySync() {
  const retryBtn = document.getElementById('retry-sync-btn');
  if (retryBtn) {
    retryBtn.addEventListener('click', () => {
      void loadRemoteCatalog();
    });
  }
}

function renderApp() {
  const app = document.getElementById('app');
  const counts = getFilterCounts();
  const activeCount = state.sites.filter((s) => s.status === 'active').length;
  const checkinCount = counts.checkin;
  const totalLinks = state.sites.reduce((acc, s) => acc + (s.links || []).length, 0);

  document.title = `公益站邀请链接清单 · ${state.verifiedDate} 核查`;

  const filterDefs = [
    { key: 'all', label: '全部', count: counts.all },
    { key: 'checkin', label: '有每日签到', count: counts.checkin },
    { key: 'has-concurrency', label: '标明并发', count: counts['has-concurrency'] },
    { key: 'image', label: '生图', count: counts.image },
    { key: 'paused', label: '拉闸中', count: counts.paused },
  ];

  app.innerHTML = `
    <header class="topbar">
      <div class="container topbar-inner">
        <div class="brand">
          <span class="brand-mark">${iconSvg(Link2, 18, 2.2)}</span>
          <div class="brand-title-group">
            <h1 class="brand-title">公益站邀请链接清单</h1>
            <span class="verified-badge">${iconSvg(CalendarCheck2, 12, 2.2)}${escapeHtml(state.verifiedDate)} 核查</span>
          </div>
        </div>

        <div class="topbar-actions">
          <div class="segmented" role="tablist" aria-label="视图切换">
            <button type="button" class="segmented-btn ${state.view === 'cards' ? 'is-active' : ''}" data-view="cards" role="tab" aria-selected="${state.view === 'cards'}" title="卡片视图">
              ${iconSvg(LayoutGrid, 14, 2)}<span>卡片</span>
            </button>
            <button type="button" class="segmented-btn ${state.view === 'table' ? 'is-active' : ''}" data-view="table" role="tab" aria-selected="${state.view === 'table'}" title="表格对比">
              ${iconSvg(Table2, 14, 2)}<span>对比表</span>
            </button>
          </div>

          <button type="button" class="btn" id="copy-all-btn" title="复制全部邀请链接">
            ${iconSvg(Copy, 14, 2)}<span>复制全部</span>
          </button>

          <a class="btn btn-primary" href="./submit.html" title="注册并登录投稿公益站">
            ${iconSvg(PlusCircle, 14, 2)}<span>投稿</span>
          </a>

          <a class="btn btn-icon" href="./admin.html" title="管理后台" aria-label="管理后台">
            ${iconSvg(Settings2, 15, 2)}
          </a>
        </div>
      </div>
    </header>

    <section class="kpi-band" aria-label="清单概览">
      <div class="container">
        <div class="kpi-grid">
          <div class="kpi-item"><span class="kpi-label">收录站点</span><span class="kpi-value">${state.sites.length}</span></div>
          <div class="kpi-item"><span class="kpi-label">正常可用</span><span class="kpi-value accent">${activeCount}</span></div>
          <div class="kpi-item"><span class="kpi-label">支持每日签到</span><span class="kpi-value">${checkinCount}</span></div>
          <div class="kpi-item"><span class="kpi-label">可用邀请入口</span><span class="kpi-value">${totalLinks}</span></div>
        </div>
      </div>
    </section>

    <section class="toolbar-band" aria-label="筛选与排序">
      <div class="container toolbar-row">
        <div class="filter-tabs" role="group" aria-label="分类筛选">
          ${filterDefs
            .map(
              (f) => `<button type="button" class="filter-tab ${state.filter === f.key ? 'is-active' : ''}" data-filter="${f.key}"><span>${f.label}</span><span class="filter-count">${f.count}</span></button>`
            )
            .join('')}
        </div>

        <div class="toolbar-controls">
          <div class="search-box">
            <span class="search-icon">${iconSvg(Search, 14, 2)}</span>
            <input type="search" id="search-input" class="search-input" placeholder="搜索站点、签到或奖励..." value="${escapeHtml(state.query)}" aria-label="搜索站点" />
            ${state.query ? `<button type="button" class="search-clear" id="search-clear" title="清除搜索" aria-label="清除搜索">${iconSvg(X, 13, 2)}</button>` : ''}
          </div>

          <select id="sort-select" class="sort-select" aria-label="排序方式">
            <option value="default" ${state.sort === 'default' ? 'selected' : ''}>默认排序</option>
            <option value="checkin" ${state.sort === 'checkin' ? 'selected' : ''}>每日签到优先</option>
            <option value="concurrency" ${state.sort === 'concurrency' ? 'selected' : ''}>并发限制优先</option>
            <option value="name" ${state.sort === 'name' ? 'selected' : ''}>按名称排序</option>
          </select>
        </div>
      </div>
    </section>

    <main class="main-content">
      <div class="container" id="results-region"></div>
    </main>

    <footer class="site-footer">
      <div class="container footer-inner">
        <span>公益站邀请链接清单 · 数据核查日期 ${escapeHtml(state.verifiedDate)}</span>
        <span>站点政策与额度可能随站方调整变化，请以注册页实时说明为准</span>
      </div>
    </footer>

    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  `;

  bindEvents();
  renderContentOnly();
}

function bindEvents() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.view;
      document.querySelectorAll('[data-view]').forEach((b) => {
        const active = b.dataset.view === state.view;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderContentOnly();
    });
  });

  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.filter === state.filter);
      });
      renderContentOnly();
    });
  });

  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderContentOnly();
      const existingClear = document.getElementById('search-clear');
      if (state.query && !existingClear) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'search-clear';
        btn.className = 'search-clear';
        btn.title = '清除搜索';
        btn.setAttribute('aria-label', '清除搜索');
        btn.innerHTML = iconSvg(X, 13, 2);
        btn.addEventListener('click', () => {
          state.query = '';
          searchInput.value = '';
          btn.remove();
          renderContentOnly();
          searchInput.focus();
        });
        searchInput.parentElement.appendChild(btn);
      } else if (!state.query && existingClear) {
        existingClear.remove();
      }
    });
  }

  const clearBtn = document.getElementById('search-clear');
  if (clearBtn && searchInput) {
    clearBtn.addEventListener('click', () => {
      state.query = '';
      searchInput.value = '';
      clearBtn.remove();
      renderContentOnly();
      searchInput.focus();
    });
  }

  const sortSelect = document.getElementById('sort-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderContentOnly();
    });
  }

  const copyAllBtn = document.getElementById('copy-all-btn');
  if (copyAllBtn) {
    copyAllBtn.addEventListener('click', () => {
      const filtered = getFilteredSites();
      const lines = filtered.flatMap((site) =>
        (site.links || []).map((l) => {
          const suffix = site.links.length > 1 ? ` (${l.label})` : '';
          return `${site.name}${suffix}: ${l.url}`;
        })
      );
      copyText(lines.join('\n'), 'all', `已复制 ${lines.length} 条邀请链接`);
    });
  }

  const resultsRegion = document.getElementById('results-region');
  if (resultsRegion) {
    resultsRegion.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-copy-url]');
      if (!btn) return;
      copyText(btn.dataset.copyUrl, btn.dataset.copyKey, `已复制 ${btn.dataset.copyLabel} 邀请链接`);
    });
  }
}

async function loadRemoteCatalog() {
  if (!isSupabaseConfigured) return;
  state.dataSource = 'loading';
  state.loadError = null;
  renderContentOnly();

  try {
    const remote = await fetchPublicCatalog();
    if (remote.sites.length > 0) {
      state.sites = remote.sites;
    }
    if (remote.verifiedDate) {
      state.verifiedDate = remote.verifiedDate;
    }
    state.dataSource = 'supabase';
    state.loadError = null;
    renderApp();
  } catch (err) {
    state.dataSource = 'fallback';
    state.loadError = err?.message || '网络连接异常';
    renderContentOnly();
  }
}

renderApp();
if (isSupabaseConfigured) {
  void loadRemoteCatalog();
}