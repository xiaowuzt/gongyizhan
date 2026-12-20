import './styles.css';
import './admin.css';
import {
  ShieldCheck,
  LogOut,
  ArrowLeft,
  Plus,
  RefreshCw,
  Download,
  Upload,
  Check,
  Search,
  X,
  CalendarCheck2,
  Loader2,
  Save,
  Database,
} from 'lucide';
import { SITES as BUILTIN_SITES, VERIFIED_DATE as BUILTIN_DATE } from './data.js';
import { normalizeSiteInput, slugifySiteId, validateSiteInput } from './model.js';
import {
  isSupabaseConfigured,
  fetchPublicCatalog,
  getAdminSession,
  signInAdmin,
  signOutAdmin,
  saveSite,
  updateSiteStatus,
  deleteSite,
  reorderSites,
  saveSiteMeta,
  bulkUpsertSites,
} from './supabase.js';
import {
  iconSvg,
  escapeHtml,
  renderNotConfiguredView,
  renderLoginView,
  renderUnauthorizedView,
  renderAdminTable,
  renderSiteModal,
  renderDeleteModal,
  renderImportModal,
} from './admin-ui.js';

const state = {
  authLoading: true,
  configured: isSupabaseConfigured,
  user: null,
  isAdmin: false,
  authError: null,
  loginEmail: '',
  loginSubmitting: false,

  loadingData: false,
  loadError: null,
  sites: [],
  verifiedDate: BUILTIN_DATE,
  savingDate: false,
  busyId: null,

  filter: 'all',
  query: '',

  modal: null,
};

let toastTimer = null;

function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function showToast(message) {
  const toastEl = document.getElementById('admin-toast');
  if (!toastEl) return;
  toastEl.innerHTML = `${iconSvg(Check, 15, 2.2)}<span>${escapeHtml(message)}</span>`;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 2400);
}

async function copyRawText(text, successMsg) {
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
    showToast(successMsg);
  } catch {
    showToast('复制失败，请手动复制');
  }
}

function createEmptyDraft() {
  return {
    id: '',
    name: '',
    subtitle: '',
    status: 'active',
    category: 'api',
    hasCheckin: true,
    checkinScore: 0,
    checkinHighlight: '',
    concurrencyValue: null,
    signupBonus: '',
    dailyCheckin: '',
    inviteReward: '',
    concurrency: '未标明',
    links: [{ label: '邀请链接', url: '', channel: 'web' }],
    idTouched: false,
  };
}

function getFilteredSites() {
  const q = state.query.trim().toLowerCase();
  return state.sites.filter((site) => {
    if (state.filter === 'active' && site.status !== 'active') return false;
    if (state.filter === 'paused' && site.status !== 'paused') return false;
    if (state.filter === 'image' && site.category !== 'image') return false;
    if (state.filter === 'checkin' && !site.hasCheckin) return false;
    if (!q) return true;
    const hay = [
      site.id,
      site.name,
      site.subtitle,
      site.dailyCheckin,
      site.signupBonus,
      site.inviteReward,
      ...(site.links || []).map((l) => `${l.label} ${l.url}`),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

function getFilterCounts() {
  return {
    all: state.sites.length,
    active: state.sites.filter((s) => s.status === 'active').length,
    paused: state.sites.filter((s) => s.status === 'paused').length,
    image: state.sites.filter((s) => s.category === 'image').length,
    checkin: state.sites.filter((s) => s.hasCheckin).length,
  };
}

function renderModalRoot() {
  const modalRoot = document.getElementById('admin-modal-root');
  if (!modalRoot) return;
  if (!state.modal) {
    modalRoot.innerHTML = '';
    return;
  }

  if (state.modal.type === 'site') {
    modalRoot.innerHTML = renderSiteModal(state.modal);
    bindSiteModalEvents();
  } else if (state.modal.type === 'delete') {
    modalRoot.innerHTML = renderDeleteModal(state.modal);
    bindDeleteModalEvents();
  } else if (state.modal.type === 'import') {
    modalRoot.innerHTML = renderImportModal(state.modal);
    bindImportModalEvents();
  }
}

function renderTableRegion() {
  const region = document.getElementById('admin-table-region');
  if (!region) return;

  if (state.loadingData && state.sites.length === 0) {
    region.innerHTML = `
      <div class="empty-state">
        <div>${iconSvg(Loader2, 24, 2, 'spin')}</div>
        <p>正在从数据库加载站点列表...</p>
      </div>
    `;
    return;
  }

  const filtered = getFilteredSites();
  const canReorder = state.filter === 'all' && state.query.trim() === '';

  const errorBanner = state.loadError
    ? `<div class="alert alert-danger" role="alert">${iconSvg(Database, 15, 2)}<span>${escapeHtml(state.loadError)}</span></div>`
    : '';

  region.innerHTML = `
    ${errorBanner}
    <div class="results-meta">
      <span>显示 ${filtered.length} / ${state.sites.length} 个站点</span>
      <span>${canReorder ? '可直接点击上下箭头调整前台顺序' : '清除筛选/搜索后可调整顺序'}</span>
    </div>
    ${renderAdminTable({
      sites: filtered,
      totalCount: state.sites.length,
      canReorder,
      busyId: state.busyId,
    })}
  `;

  bindTableRegionEvents();
}

function render() {
  const app = document.getElementById('admin-app');
  if (!app) return;

  if (!state.configured) {
    app.innerHTML = `${renderNotConfiguredView()}<div id="admin-toast" class="toast" role="status" aria-live="polite"></div>`;
    return;
  }

  if (state.authLoading) {
    app.innerHTML = `
      <div class="admin-auth-wrap">
        <main class="admin-auth-main">
          <section class="auth-panel" style="text-align: center; padding: 36px 24px;">
            <div>${iconSvg(Loader2, 24, 2, 'spin')}</div>
            <p style="margin: 12px 0 0; color: var(--text-muted);">正在验证管理员会话...</p>
          </section>
        </main>
      </div>
      <div id="admin-toast" class="toast" role="status" aria-live="polite"></div>
    `;
    return;
  }

  if (!state.user) {
    app.innerHTML = `${renderLoginView({
      email: state.loginEmail,
      error: state.authError,
      submitting: state.loginSubmitting,
    })}<div id="admin-toast" class="toast" role="status" aria-live="polite"></div>`;
    bindLoginEvents();
    return;
  }

  if (!state.isAdmin) {
    app.innerHTML = `${renderUnauthorizedView({
      user: state.user,
      error: state.authError,
    })}<div id="admin-toast" class="toast" role="status" aria-live="polite"></div>`;
    bindUnauthorizedEvents();
    return;
  }

  const counts = getFilterCounts();
  const filterDefs = [
    { key: 'all', label: '全部', count: counts.all },
    { key: 'active', label: '可用', count: counts.active },
    { key: 'paused', label: '拉闸中', count: counts.paused },
    { key: 'checkin', label: '有签到', count: counts.checkin },
    { key: 'image', label: '生图', count: counts.image },
  ];

  app.innerHTML = `
    <header class="topbar">
      <div class="container topbar-inner">
        <div class="brand">
          <span class="brand-mark">${iconSvg(ShieldCheck, 18, 2.2)}</span>
          <div class="brand-title-group">
            <h1 class="brand-title">公益站管理后台</h1>
            <span class="verified-badge">${iconSvg(Database, 12, 2.2)}Supabase 实时库</span>
          </div>
        </div>
        <div class="topbar-actions">
          <span class="admin-user-pill" title="${escapeHtml(state.user.email || '')}">${escapeHtml(state.user.email || state.user.id)}</span>
          <a class="btn" href="./" title="查看前台首页">
            ${iconSvg(ArrowLeft, 14, 2)}
            <span>前台首页</span>
          </a>
          <button type="button" class="btn btn-icon" id="admin-signout-btn" title="退出登录" aria-label="退出登录">
            ${iconSvg(LogOut, 15, 2)}
          </button>
        </div>
      </div>
    </header>

    <section class="meta-band" aria-label="全局核查日期与数据操作">
      <div class="container meta-band-row">
        <div class="meta-date-group">
          <label class="meta-date-label" for="meta-verified-date">${iconSvg(CalendarCheck2, 14, 2)} 核查日期</label>
          <input type="date" id="meta-verified-date" class="meta-date-input" value="${escapeHtml(state.verifiedDate)}" />
          <button type="button" class="btn" id="set-today-btn" style="height: 34px; padding: 0 10px;">今天</button>
          <button type="button" class="btn" id="save-date-btn" ${state.savingDate ? 'disabled' : ''}>
            ${state.savingDate ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(Save, 14, 2)}
            <span>保存日期</span>
          </button>
        </div>

        <div class="meta-actions">
          <button type="button" class="btn" id="refresh-data-btn" title="从数据库刷新" ${state.loadingData ? 'disabled' : ''}>
            ${iconSvg(RefreshCw, 14, 2, state.loadingData ? 'spin' : '')}
            <span>刷新</span>
          </button>
          <button type="button" class="btn" id="export-json-btn" title="导出 JSON 备份">
            ${iconSvg(Download, 14, 2)}
            <span>导出</span>
          </button>
          <button type="button" class="btn" id="open-import-btn" title="批量导入 JSON">
            ${iconSvg(Upload, 14, 2)}
            <span>导入</span>
          </button>
          <button type="button" class="btn btn-primary" id="open-add-site-btn">
            ${iconSvg(Plus, 14, 2.2)}
            <span>新增站点</span>
          </button>
        </div>
      </div>
    </section>

    <section class="toolbar-band" aria-label="筛选与搜索">
      <div class="container toolbar-row">
        <div class="filter-tabs" role="group" aria-label="分类筛选">
          ${filterDefs
            .map(
              (f) => `<button type="button" class="filter-tab ${state.filter === f.key ? 'is-active' : ''}" data-admin-filter="${f.key}"><span>${f.label}</span><span class="filter-count">${f.count}</span></button>`
            )
            .join('')}
        </div>
        <div class="toolbar-controls">
          <div class="search-box">
            <span class="search-icon">${iconSvg(Search, 14, 2)}</span>
            <input type="search" id="admin-search-input" class="search-input" placeholder="搜索站点名称、ID 或链接..." value="${escapeHtml(state.query)}" aria-label="搜索站点" />
            ${state.query ? `<button type="button" class="search-clear" id="admin-search-clear" title="清除搜索" aria-label="清除搜索">${iconSvg(X, 13, 2)}</button>` : ''}
          </div>
        </div>
      </div>
    </section>

    <main class="main-content">
      <div class="container" id="admin-table-region"></div>
    </main>

    <div id="admin-modal-root"></div>
    <div id="admin-toast" class="toast" role="status" aria-live="polite"></div>
  `;

  bindWorkspaceEvents();
  renderTableRegion();
  renderModalRoot();
}

function bindLoginEvents() {
  const form = document.getElementById('login-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const emailInput = document.getElementById('login-email');
    const passwordInput = document.getElementById('login-password');
    state.loginEmail = emailInput.value.trim();
    const password = passwordInput.value;
    state.authError = null;
    state.loginSubmitting = true;
    render();

    try {
      await signInAdmin(state.loginEmail, password);
      await refreshAuthAndData();
    } catch (err) {
      state.authError = err?.message || '登录失败，请检查邮箱或密码';
      state.loginSubmitting = false;
      render();
    }
  });
}

function bindUnauthorizedEvents() {
  const copyBtn = document.getElementById('copy-grant-sql-btn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const sql = document.getElementById('grant-sql-text')?.textContent || '';
      void copyRawText(sql, '已复制授权 SQL');
    });
  }
  const recheckBtn = document.getElementById('recheck-admin-btn');
  if (recheckBtn) {
    recheckBtn.addEventListener('click', () => {
      void refreshAuthAndData();
    });
  }
  const signoutBtn = document.getElementById('signout-btn');
  if (signoutBtn) {
    signoutBtn.addEventListener('click', async () => {
      await signOutAdmin();
      state.user = null;
      state.isAdmin = false;
      state.authError = null;
      render();
    });
  }
}

function bindWorkspaceEvents() {
  document.getElementById('admin-signout-btn')?.addEventListener('click', async () => {
    try {
      await signOutAdmin();
      state.user = null;
      state.isAdmin = false;
      state.sites = [];
      state.modal = null;
      render();
    } catch (err) {
      showToast(err?.message || '退出失败');
    }
  });

  const dateInput = document.getElementById('meta-verified-date');
  document.getElementById('set-today-btn')?.addEventListener('click', () => {
    const today = todayIsoDate();
    state.verifiedDate = today;
    if (dateInput) dateInput.value = today;
  });

  document.getElementById('save-date-btn')?.addEventListener('click', async () => {
    const val = (dateInput?.value || '').trim();
    if (!val) {
      showToast('请输入有效日期');
      return;
    }
    state.savingDate = true;
    render();
    try {
      await saveSiteMeta('verified_date', val);
      state.verifiedDate = val;
      showToast(`已更新核查日期为 ${val}`);
    } catch (err) {
      showToast(err?.message || '保存日期失败');
    } finally {
      state.savingDate = false;
      render();
    }
  });

  document.getElementById('refresh-data-btn')?.addEventListener('click', () => {
    void loadSitesData(true);
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const payload = {
      verifiedDate: state.verifiedDate,
      exportedAt: new Date().toISOString(),
      sites: state.sites,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gongyizhan-sites-${todayIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已导出 ${state.sites.length} 个站点`);
  });

  document.getElementById('open-import-btn')?.addEventListener('click', () => {
    state.modal = { type: 'import', jsonText: '', error: null, importing: false };
    renderModalRoot();
  });

  document.getElementById('open-add-site-btn')?.addEventListener('click', () => {
    state.modal = { type: 'site', mode: 'create', draft: createEmptyDraft(), error: null, saving: false };
    renderModalRoot();
  });

  document.querySelectorAll('[data-admin-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filter = btn.dataset.adminFilter;
      document.querySelectorAll('[data-admin-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.adminFilter === state.filter);
      });
      renderTableRegion();
    });
  });

  const searchInput = document.getElementById('admin-search-input');
  searchInput?.addEventListener('input', (e) => {
    state.query = e.target.value;
    renderTableRegion();
    const existing = document.getElementById('admin-search-clear');
    if (state.query && !existing) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'admin-search-clear';
      btn.className = 'search-clear';
      btn.title = '清除搜索';
      btn.setAttribute('aria-label', '清除搜索');
      btn.innerHTML = iconSvg(X, 13, 2);
      btn.addEventListener('click', () => {
        state.query = '';
        searchInput.value = '';
        btn.remove();
        renderTableRegion();
        searchInput.focus();
      });
      searchInput.parentElement.appendChild(btn);
    } else if (!state.query && existing) {
      existing.remove();
    }
  });

  document.getElementById('admin-search-clear')?.addEventListener('click', () => {
    state.query = '';
    if (searchInput) searchInput.value = '';
    document.getElementById('admin-search-clear')?.remove();
    renderTableRegion();
    searchInput?.focus();
  });
}

function bindTableRegionEvents() {
  document.getElementById('seed-builtin-btn')?.addEventListener('click', async () => {
    state.loadingData = true;
    renderTableRegion();
    try {
      await bulkUpsertSites(BUILTIN_SITES);
      await saveSiteMeta('verified_date', BUILTIN_DATE);
      await loadSitesData(false);
      showToast(`已导入 ${BUILTIN_SITES.length} 个初始站点`);
    } catch (err) {
      state.loadError = err?.message || '导入失败';
      state.loadingData = false;
      renderTableRegion();
    }
  });

  document.getElementById('empty-add-site-btn')?.addEventListener('click', () => {
    state.modal = { type: 'site', mode: 'create', draft: createEmptyDraft(), error: null, saving: false };
    renderModalRoot();
  });

  const region = document.getElementById('admin-table-region');
  if (!region) return;
  region.onclick = async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const idx = state.sites.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const site = state.sites[idx];

    if (action === 'edit') {
      state.modal = {
        type: 'site',
        mode: 'edit',
        draft: {
          ...site,
          links: (site.links || []).map((l) => ({ ...l })),
          idTouched: true,
        },
        error: null,
        saving: false,
      };
      renderModalRoot();
    } else if (action === 'delete') {
      state.modal = { type: 'delete', site, deleting: false, error: null };
      renderModalRoot();
    } else if (action === 'toggle-status') {
      const nextStatus = site.status === 'paused' ? 'active' : 'paused';
      state.busyId = id;
      renderTableRegion();
      try {
        const updated = await updateSiteStatus(id, nextStatus);
        state.sites[idx] = updated;
        showToast(`${site.name} 已切换为${nextStatus === 'paused' ? '拉闸中' : '可用'}`);
      } catch (err) {
        showToast(err?.message || '切换状态失败');
      } finally {
        state.busyId = null;
        render();
      }
    } else if (action === 'move-up' || action === 'move-down') {
      const targetIdx = action === 'move-up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.sites.length) return;
      const reordered = [...state.sites];
      [reordered[idx], reordered[targetIdx]] = [reordered[targetIdx], reordered[idx]];
      state.busyId = id;
      renderTableRegion();
      try {
        await reorderSites(reordered.map((s) => s.id));
        state.sites = reordered.map((s, i) => ({ ...s, sortOrder: (i + 1) * 10 }));
        showToast('顺序已保存');
      } catch (err) {
        showToast(err?.message || '调整顺序失败');
      } finally {
        state.busyId = null;
        renderTableRegion();
      }
    }
  };
}

function syncDraftFromForm() {
  if (!state.modal || state.modal.type !== 'site') return;
  const form = document.getElementById('site-editor-form');
  if (!form) return;
  const draft = state.modal.draft;

  draft.name = form.querySelector('#field-name')?.value ?? draft.name;
  if (state.modal.mode === 'create') {
    draft.id = form.querySelector('#field-id')?.value ?? draft.id;
  }
  draft.subtitle = form.querySelector('#field-subtitle')?.value ?? draft.subtitle;
  draft.hasCheckin = Boolean(form.querySelector('#field-has-checkin')?.checked);
  draft.checkinScore = form.querySelector('#field-checkin-score')?.value ?? '0';
  draft.checkinHighlight = form.querySelector('#field-checkin-highlight')?.value ?? '';
  draft.dailyCheckin = form.querySelector('#field-daily-checkin')?.value ?? '';
  draft.concurrency = form.querySelector('#field-concurrency')?.value ?? '';
  const concRaw = form.querySelector('#field-concurrency-value')?.value ?? '';
  draft.concurrencyValue = concRaw === '' ? null : concRaw;
  draft.signupBonus = form.querySelector('#field-signup-bonus')?.value ?? '';
  draft.inviteReward = form.querySelector('#field-invite-reward')?.value ?? '';

  const linkRows = [...form.querySelectorAll('[data-link-index]')];
  draft.links = linkRows.map((row) => ({
    label: row.querySelector('[data-link-field="label"]')?.value ?? '',
    url: row.querySelector('[data-link-field="url"]')?.value ?? '',
    channel: row.querySelector('[data-link-field="channel"]')?.value ?? 'web',
  }));
}

function bindSiteModalEvents() {
  const backdrop = document.getElementById('modal-backdrop');
  const form = document.getElementById('site-editor-form');
  if (!backdrop || !form) return;

  backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.modal?.saving) return;
      state.modal = null;
      renderModalRoot();
    });
  });

  const nameInput = form.querySelector('#field-name');
  const idInput = form.querySelector('#field-id');
  if (state.modal.mode === 'create' && nameInput && idInput) {
    idInput.addEventListener('input', () => {
      state.modal.draft.idTouched = idInput.value.trim().length > 0;
    });
    nameInput.addEventListener('input', () => {
      if (!state.modal.draft.idTouched) {
        const autoId = slugifySiteId(nameInput.value);
        idInput.value = autoId;
        state.modal.draft.id = autoId;
      }
    });
  }

  form.querySelectorAll('[data-set-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm();
      state.modal.draft.status = btn.dataset.setStatus;
      renderModalRoot();
    });
  });

  form.querySelectorAll('[data-set-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm();
      state.modal.draft.category = btn.dataset.setCategory;
      renderModalRoot();
    });
  });

  form.querySelector('#field-has-checkin')?.addEventListener('change', (e) => {
    syncDraftFromForm();
    state.modal.draft.hasCheckin = e.target.checked;
    if (!e.target.checked) {
      state.modal.draft.checkinScore = 0;
      if (!state.modal.draft.checkinHighlight) state.modal.draft.checkinHighlight = '无';
      if (!state.modal.draft.dailyCheckin) state.modal.draft.dailyCheckin = '无';
    }
    renderModalRoot();
  });

  form.querySelector('#add-link-row-btn')?.addEventListener('click', () => {
    syncDraftFromForm();
    state.modal.draft.links.push({ label: '邀请链接', url: '', channel: 'web' });
    renderModalRoot();
  });

  form.querySelectorAll('[data-remove-link]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm();
      const idx = Number(btn.dataset.removeLink);
      if (state.modal.draft.links.length > 1) {
        state.modal.draft.links.splice(idx, 1);
        renderModalRoot();
      }
    });
  });

  form.querySelectorAll('[data-link-field="url"]').forEach((urlInput) => {
    urlInput.addEventListener('change', () => {
      const row = urlInput.closest('[data-link-index]');
      const channelSelect = row?.querySelector('[data-link-field="channel"]');
      if (channelSelect && /^https?:\/\/(t\.me|telegram\.me)\//i.test(urlInput.value.trim())) {
        channelSelect.value = 'telegram';
      }
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    syncDraftFromForm();
    const normalized = normalizeSiteInput(state.modal.draft);
    const check = validateSiteInput(normalized);
    if (!check.ok) {
      state.modal.error = check.errors[0];
      renderModalRoot();
      return;
    }

    if (state.modal.mode === 'create' && state.sites.some((s) => s.id === normalized.id)) {
      state.modal.error = `站点 ID「${normalized.id}」已存在，请换一个 ID。`;
      renderModalRoot();
      return;
    }

    const nextOrder =
      state.modal.mode === 'edit'
        ? state.modal.draft.sortOrder
        : state.sites.reduce((max, s) => Math.max(max, s.sortOrder || 0), 0) + 10;

    state.modal.error = null;
    state.modal.saving = true;
    renderModalRoot();

    try {
      await saveSite(normalized, nextOrder);
      const actionName = state.modal.mode === 'edit' ? '更新' : '新增';
      state.modal = null;
      await loadSitesData(false);
      showToast(`已${actionName}站点「${normalized.name}」`);
    } catch (err) {
      state.modal.saving = false;
      state.modal.error = err?.message || '保存失败';
      renderModalRoot();
    }
  });
}

function bindDeleteModalEvents() {
  const backdrop = document.getElementById('modal-backdrop');
  if (!backdrop) return;
  backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.modal?.deleting) return;
      state.modal = null;
      renderModalRoot();
    });
  });

  document.getElementById('confirm-delete-btn')?.addEventListener('click', async () => {
    const target = state.modal.site;
    state.modal.deleting = true;
    state.modal.error = null;
    renderModalRoot();

    try {
      await deleteSite(target.id);
      state.modal = null;
      await loadSitesData(false);
      showToast(`已删除站点「${target.name}」`);
    } catch (err) {
      state.modal.deleting = false;
      state.modal.error = err?.message || '删除失败';
      renderModalRoot();
    }
  });
}

function bindImportModalEvents() {
  const backdrop = document.getElementById('modal-backdrop');
  const textarea = document.getElementById('import-json-textarea');
  if (!backdrop || !textarea) return;

  backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.modal?.importing) return;
      state.modal = null;
      renderModalRoot();
    });
  });

  document.getElementById('import-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    state.modal.jsonText = text;
    textarea.value = text;
  });

  document.getElementById('load-builtin-json-btn')?.addEventListener('click', () => {
    const text = JSON.stringify(BUILTIN_SITES, null, 2);
    state.modal.jsonText = text;
    textarea.value = text;
  });

  document.getElementById('confirm-import-btn')?.addEventListener('click', async () => {
    const rawText = textarea.value.trim();
    state.modal.jsonText = rawText;
    if (!rawText) {
      state.modal.error = '请先粘贴或选择 JSON 内容。';
      renderModalRoot();
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      state.modal.error = 'JSON 格式解析失败，请检查语法。';
      renderModalRoot();
      return;
    }

    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.sites) ? parsed.sites : null;
    if (!list || list.length === 0) {
      state.modal.error = '未找到有效的站点数组（支持 [...] 或 { "sites": [...] }）。';
      renderModalRoot();
      return;
    }

    state.modal.error = null;
    state.modal.importing = true;
    renderModalRoot();

    try {
      const saved = await bulkUpsertSites(list);
      if (parsed && !Array.isArray(parsed) && typeof parsed.verifiedDate === 'string' && parsed.verifiedDate.trim()) {
        await saveSiteMeta('verified_date', parsed.verifiedDate.trim());
      }
      state.modal = null;
      await loadSitesData(false);
      showToast(`已成功写入 ${saved.length} 个站点`);
    } catch (err) {
      state.modal.importing = false;
      state.modal.error = err?.message || '批量导入失败';
      renderModalRoot();
    }
  });
}

async function loadSitesData(notify) {
  state.loadingData = true;
  state.loadError = null;
  renderTableRegion();
  try {
    const data = await fetchPublicCatalog();
    state.sites = data.sites;
    if (data.verifiedDate) {
      state.verifiedDate = data.verifiedDate;
    }
    state.loadError = null;
    if (notify) showToast(`已同步 ${state.sites.length} 个站点`);
  } catch (err) {
    state.loadError = err?.message || '加载失败';
  } finally {
    state.loadingData = false;
    render();
  }
}

async function refreshAuthAndData() {
  state.authLoading = true;
  state.authError = null;
  render();

  const session = await getAdminSession();
  state.configured = session.configured;
  state.user = session.user;
  state.isAdmin = session.isAdmin;
  state.authError = session.error;
  state.authLoading = false;
  state.loginSubmitting = false;

  if (state.configured && state.user && state.isAdmin) {
    render();
    await loadSitesData(false);
  } else {
    render();
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.modal && !state.modal.saving && !state.modal.deleting && !state.modal.importing) {
    state.modal = null;
    renderModalRoot();
  }
});

void refreshAuthAndData();