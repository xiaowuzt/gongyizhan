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
  Send,
  ClipboardCheck,
  LayoutList,
  Users,
  Lock,
} from 'lucide';
import { SITES as BUILTIN_SITES, VERIFIED_DATE as BUILTIN_DATE } from './data.js';
import { getRoleCapabilities, ROLE_LABELS } from './model.js';
import {
  isSupabaseConfigured,
  fetchPublicCatalog,
  getAdminSession,
  signInAdmin,
  signOutAdmin,
  updateSiteStatus,
  reorderSites,
  saveSiteMeta,
  bulkUpsertSites,
  fetchAllSubmissions,
  fetchAdminUsers,
  setAdminRoleByEmail,
  removeAdminUser,
} from './supabase.js';
import {
  iconSvg,
  escapeHtml,
  renderRolePill,
  renderNotConfiguredView,
  renderLoginView,
  renderUnauthorizedView,
  renderAdminTable,
  renderSubmissionsList,
  renderAdminUsersSection,
} from './admin-ui.js';
import {
  renderSiteModal,
  renderReviewModal,
  renderDeleteModal,
  renderImportModal,
} from './admin-modals.js';
import {
  bindSiteModalEvents,
  bindReviewModalEvents,
  bindDeleteModalEvents,
  bindImportModalEvents,
} from './admin-modal-handlers.js';

const state = {
  authLoading: true,
  configured: isSupabaseConfigured,
  user: null,
  role: 'anon',
  caps: getRoleCapabilities('anon'),
  isAdmin: false,
  isSuperAdmin: false,
  authError: null,
  loginEmail: '',
  loginSubmitting: false,

  activeTab: 'sites',

  loadingSites: false,
  sitesError: null,
  sites: [],
  verifiedDate: BUILTIN_DATE,
  savingDate: false,
  busyId: null,
  siteFilter: 'all',
  siteQuery: '',

  loadingSubmissions: false,
  submissionsError: null,
  submissions: [],
  reviewFilter: 'pending',

  loadingAdmins: false,
  adminsError: null,
  admins: [],
  addAdminEmail: '',
  addAdminRole: 'inspector',
  addingAdmin: false,
  busyAdminUid: null,

  modal: null,
};

let toastTimer = null;

function todayIsoDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function showToast(message) {
  const toastEl = document.getElementById('admin-toast');
  if (!toastEl) return;
  toastEl.innerHTML = `${iconSvg(Check, 15, 2.2)}<span>${escapeHtml(message)}</span>`;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2500);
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
    models: [],
    tags: [],
    tagInput: '',
    modelInput: '',
    submitterNote: '',
    idTouched: false,
  };
}

function getFilteredSites() {
  const q = state.siteQuery.trim().toLowerCase();
  return state.sites.filter((site) => {
    if (state.siteFilter === 'active' && site.status !== 'active') return false;
    if (state.siteFilter === 'paused' && site.status !== 'paused') return false;
    if (state.siteFilter === 'image' && site.category !== 'image') return false;
    if (state.siteFilter === 'checkin' && !site.hasCheckin) return false;
    if (!q) return true;
    const hay = [
      site.id,
      site.name,
      site.subtitle,
      site.dailyCheckin,
      site.signupBonus,
      site.inviteReward,
      ...(site.tags || []),
      ...(site.models || []),
      ...(site.links || []).map((l) => `${l.label} ${l.url}`),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

function getFilteredSubmissions() {
  if (state.reviewFilter === 'all') return state.submissions;
  return state.submissions.filter((s) => s.reviewStatus === state.reviewFilter);
}

function getModalCtx() {
  return { state, render, renderModalRoot, loadSitesData, loadSubmissionsData, showToast };
}

function renderModalRoot() {
  const modalRoot = document.getElementById('admin-modal-root');
  if (!modalRoot) return;
  if (!state.modal) {
    modalRoot.innerHTML = '';
    return;
  }

  const ctx = getModalCtx();
  if (state.modal.type === 'site') {
    modalRoot.innerHTML = renderSiteModal({
      ...state.modal,
      canEditLinks: state.caps.canEditSiteLinks,
      callerRole: state.role,
    });
    bindSiteModalEvents(ctx);
  } else if (state.modal.type === 'review') {
    modalRoot.innerHTML = renderReviewModal(state.modal);
    bindReviewModalEvents(ctx);
  } else if (state.modal.type === 'delete') {
    modalRoot.innerHTML = renderDeleteModal(state.modal);
    bindDeleteModalEvents(ctx);
  } else if (state.modal.type === 'import') {
    modalRoot.innerHTML = renderImportModal(state.modal);
    bindImportModalEvents(ctx);
  }
}

function renderSitesTabBody() {
  const caps = state.caps;
  const counts = {
    all: state.sites.length,
    active: state.sites.filter((s) => s.status === 'active').length,
    paused: state.sites.filter((s) => s.status === 'paused').length,
    checkin: state.sites.filter((s) => s.hasCheckin).length,
    image: state.sites.filter((s) => s.category === 'image').length,
  };
  const filterDefs = [
    { key: 'all', label: '全部', count: counts.all },
    { key: 'active', label: '可用', count: counts.active },
    { key: 'paused', label: '拉闸中', count: counts.paused },
    { key: 'checkin', label: '有签到', count: counts.checkin },
    { key: 'image', label: '生图', count: counts.image },
  ];

  const filtered = getFilteredSites();
  const canReorder = caps.canReorderSites && state.siteFilter === 'all' && state.siteQuery.trim() === '';

  const dateControls = caps.canEditMeta
    ? `
      <label class="meta-date-label" for="meta-verified-date">${iconSvg(CalendarCheck2, 14, 2)} 核查日期</label>
      <input type="date" id="meta-verified-date" class="meta-date-input" value="${escapeHtml(state.verifiedDate)}" />
      <button type="button" class="btn" id="set-today-btn" style="height: 34px; padding: 0 10px;">今天</button>
      <button type="button" class="btn" id="save-date-btn" ${state.savingDate ? 'disabled' : ''}>
        ${state.savingDate ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(Save, 14, 2)}<span>保存日期</span>
      </button>
    `
    : `
      <span class="meta-date-label">${iconSvg(CalendarCheck2, 14, 2)} 核查日期：<code>${escapeHtml(state.verifiedDate)}</code></span>
      <span class="lock-note">${iconSvg(Lock, 12, 2.2)}<span>${state.role === 'inspector' ? 'L1 巡检员：可切拉闸与改站点信息，邀请链接已锁定' : 'L2 审核员：邀请链接已锁定，无删除权限'}</span></span>
    `;

  const addActionBtn = caps.canDirectCreateSite
    ? `<button type="button" class="btn btn-primary" id="open-add-site-btn">${iconSvg(Plus, 14, 2.2)}<span>新增站点</span></button>`
    : caps.canSubmitNewSite
      ? `<button type="button" class="btn btn-primary" id="open-add-site-btn">${iconSvg(Send, 14, 2)}<span>提交新公益站</span></button>`
      : '';

  const roleSummaryHint = caps.canDeleteSite
    ? canReorder
      ? '可点击上下箭头调整前台顺序'
      : '清除筛选/搜索后可调序'
    : caps.canReorderSites
      ? canReorder
        ? 'L3 可调序与改链接，新增需超管审核，无删站权限'
        : '清除筛选/搜索后可调序'
      : '仅支持修改站点信息与切换拉闸状态（邀请链接受保护）';

  return `
    <section class="meta-band" aria-label="全局核查日期与数据操作">
      <div class="container meta-band-row">
        <div class="meta-date-group">${dateControls}</div>
        <div class="meta-actions">
          <button type="button" class="btn" id="refresh-data-btn" ${state.loadingSites ? 'disabled' : ''}>${iconSvg(RefreshCw, 14, 2, state.loadingSites ? 'spin' : '')}<span>刷新</span></button>
          <button type="button" class="btn" id="export-json-btn">${iconSvg(Download, 14, 2)}<span>导出</span></button>
          ${caps.canBulkImport ? `<button type="button" class="btn" id="open-import-btn">${iconSvg(Upload, 14, 2)}<span>导入</span></button>` : ''}
          ${addActionBtn}
        </div>
      </div>
    </section>

    <section class="toolbar-band" aria-label="筛选与搜索">
      <div class="container toolbar-row">
        <div class="filter-tabs" role="group">
          ${filterDefs
            .map(
              (f) => `<button type="button" class="filter-tab ${state.siteFilter === f.key ? 'is-active' : ''}" data-admin-filter="${f.key}"><span>${f.label}</span><span class="filter-count">${f.count}</span></button>`
            )
            .join('')}
        </div>
        <div class="toolbar-controls">
          <div class="search-box">
            <span class="search-icon">${iconSvg(Search, 14, 2)}</span>
            <input type="search" id="admin-search-input" class="search-input" placeholder="搜索站点名称、ID 或链接..." value="${escapeHtml(state.siteQuery)}" aria-label="搜索站点" />
            ${state.siteQuery ? `<button type="button" class="search-clear" id="admin-search-clear" title="清除搜索" aria-label="清除搜索">${iconSvg(X, 13, 2)}</button>` : ''}
          </div>
        </div>
      </div>
    </section>

    <main class="main-content">
      <div class="container" id="admin-table-region">
        ${state.sitesError ? `<div class="alert alert-danger">${iconSvg(Database, 15, 2)}<span>${escapeHtml(state.sitesError)}</span></div>` : ''}
        <div class="results-meta">
          <span>显示 ${filtered.length} / ${state.sites.length} 个已上架站点</span>
          <span>${escapeHtml(roleSummaryHint)}</span>
        </div>
        ${renderAdminTable({
          sites: filtered,
          totalCount: state.sites.length,
          canReorder,
          caps,
          busyId: state.busyId,
        })}
      </div>
    </main>
  `;
}

function renderReviewsTabBody() {
  const caps = state.caps;
  const counts = {
    pending: state.submissions.filter((s) => s.reviewStatus === 'pending').length,
    approved: state.submissions.filter((s) => s.reviewStatus === 'approved').length,
    rejected: state.submissions.filter((s) => s.reviewStatus === 'rejected').length,
    all: state.submissions.length,
  };
  const filterDefs = [
    { key: 'pending', label: '待审核', count: counts.pending },
    { key: 'approved', label: '已通过', count: counts.approved },
    { key: 'rejected', label: '已拒绝', count: counts.rejected },
    { key: 'all', label: '全部', count: counts.all },
  ];
  const filtered = getFilteredSubmissions();

  return `
    <section class="toolbar-band" aria-label="投稿审核筛选">
      <div class="container toolbar-row">
        <div class="filter-tabs" role="group">
          ${filterDefs
            .map(
              (f) => `<button type="button" class="filter-tab ${state.reviewFilter === f.key ? 'is-active' : ''}" data-review-filter="${f.key}"><span>${f.label}</span><span class="filter-count">${f.count}</span></button>`
            )
            .join('')}
        </div>
        <div class="meta-actions">
          <button type="button" class="btn" id="refresh-reviews-btn" ${state.loadingSubmissions ? 'disabled' : ''}>
            ${iconSvg(RefreshCw, 14, 2, state.loadingSubmissions ? 'spin' : '')}<span>刷新队列</span>
          </button>
          ${
            caps.canDirectCreateSite || caps.canSubmitNewSite
              ? `<button type="button" class="btn btn-primary" id="open-add-site-btn">${iconSvg(caps.canDirectCreateSite ? Plus : Send, 14, 2)}<span>${caps.canDirectCreateSite ? '直接新增站点' : '提交新公益站'}</span></button>`
              : ''
          }
        </div>
      </div>
    </section>
    <main class="main-content">
      <div class="container" id="admin-reviews-region">
        ${state.submissionsError ? `<div class="alert alert-danger">${iconSvg(Database, 15, 2)}<span>${escapeHtml(state.submissionsError)}</span></div>` : ''}
        ${renderSubmissionsList({
          submissions: filtered,
          reviewerRole: state.role,
          reviewerUid: state.user?.id,
          loading: state.loadingSubmissions,
        })}
      </div>
    </main>
  `;
}

function renderAdminsTabBody() {
  return `
    <main class="main-content">
      <div class="container" id="admin-users-region">
        ${renderAdminUsersSection({
          admins: state.admins,
          callerRole: state.role,
          currentUserId: state.user?.id,
          loading: state.loadingAdmins,
          error: state.adminsError,
          addEmail: state.addAdminEmail,
          addRole: state.addAdminRole,
          submitting: state.addingAdmin,
          busyUserId: state.busyAdminUid,
        })}
      </div>
    </main>
  `;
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
            <p style="margin: 12px 0 0; color: var(--text-muted);">正在验证管理员会话与角色等级...</p>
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

  if (!state.caps.canAccessAdmin) {
    app.innerHTML = `${renderUnauthorizedView({
      user: state.user,
      error: state.authError,
    })}<div id="admin-toast" class="toast" role="status" aria-live="polite"></div>`;
    bindUnauthorizedEvents();
    return;
  }

  if (state.activeTab === 'reviews' && !state.caps.canViewReviews) state.activeTab = 'sites';
  if (state.activeTab === 'admins' && !state.caps.canManageAdmins) state.activeTab = 'sites';

  const pendingReviewsCount = state.submissions.filter((s) => s.reviewStatus === 'pending').length;

  app.innerHTML = `
    <header class="topbar">
      <div class="container topbar-inner">
        <div class="brand">
          <span class="brand-mark">${iconSvg(ShieldCheck, 18, 2.2)}</span>
          <div class="brand-title-group">
            <h1 class="brand-title">公益站管理后台</h1>
            ${renderRolePill(state.role)}
          </div>
        </div>
        <div class="topbar-actions">
          <span class="admin-user-pill" title="${escapeHtml(state.user.email || '')}">${escapeHtml(state.user.email || state.user.id)}</span>
          <a class="btn" href="./submit.html">${iconSvg(Send, 14, 2)}<span>投稿页</span></a>
          <a class="btn" href="./">${iconSvg(ArrowLeft, 14, 2)}<span>前台首页</span></a>
          <button type="button" class="btn btn-icon" id="admin-signout-btn" title="退出登录" aria-label="退出登录">${iconSvg(LogOut, 15, 2)}</button>
        </div>
      </div>
    </header>

    <section class="workspace-tabs-band">
      <div class="container">
        <div class="workspace-tabs" role="tablist">
          ${
            state.caps.canViewReviews
              ? `
            <button type="button" class="workspace-tab ${state.activeTab === 'reviews' ? 'is-active' : ''}" data-workspace-tab="reviews">
              ${iconSvg(ClipboardCheck, 15, 2)}<span>投稿审核</span>
              <span class="tab-badge ${pendingReviewsCount > 0 ? 'is-pending' : ''}">${pendingReviewsCount}</span>
            </button>
          `
              : ''
          }
          <button type="button" class="workspace-tab ${state.activeTab === 'sites' ? 'is-active' : ''}" data-workspace-tab="sites">
            ${iconSvg(LayoutList, 15, 2)}<span>站点管理</span>
            <span class="tab-badge">${state.sites.length}</span>
          </button>
          ${
            state.caps.canManageAdmins
              ? `
            <button type="button" class="workspace-tab ${state.activeTab === 'admins' ? 'is-active' : ''}" data-workspace-tab="admins">
              ${iconSvg(Users, 15, 2)}<span>管理员分级</span>
              <span class="tab-badge">${state.admins.length}</span>
            </button>
          `
              : ''
          }
        </div>
      </div>
    </section>

    ${
      state.activeTab === 'reviews'
        ? renderReviewsTabBody()
        : state.activeTab === 'admins'
          ? renderAdminsTabBody()
          : renderSitesTabBody()
    }

    <div id="admin-modal-root"></div>
    <div id="admin-toast" class="toast" role="status" aria-live="polite"></div>
  `;

  bindWorkspaceEvents();
  renderModalRoot();
}

function bindLoginEvents() {
  document.getElementById('login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    state.loginEmail = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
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
  document.getElementById('copy-grant-sql-btn')?.addEventListener('click', () => {
    const sql = document.getElementById('grant-sql-text')?.textContent || '';
    void copyRawText(sql, '已复制授权 SQL');
  });
  document.getElementById('recheck-admin-btn')?.addEventListener('click', () => void refreshAuthAndData());
  document.getElementById('signout-btn')?.addEventListener('click', async () => {
    await signOutAdmin();
    state.user = null;
    state.role = 'anon';
    state.caps = getRoleCapabilities('anon');
    state.isAdmin = false;
    state.isSuperAdmin = false;
    state.authError = null;
    render();
  });
}

function openAddSiteModal() {
  if (!state.caps.canDirectCreateSite && !state.caps.canSubmitNewSite) return;
  state.modal = {
    type: 'site',
    mode: state.caps.canDirectCreateSite ? 'create' : 'submit-approval',
    draft: createEmptyDraft(),
    error: null,
    saving: false,
  };
  renderModalRoot();
}

function bindWorkspaceEvents() {
  document.getElementById('admin-signout-btn')?.addEventListener('click', async () => {
    try {
      await signOutAdmin();
      state.user = null;
      state.role = 'anon';
      state.caps = getRoleCapabilities('anon');
      state.isAdmin = false;
      state.isSuperAdmin = false;
      state.sites = [];
      state.submissions = [];
      state.admins = [];
      state.modal = null;
      render();
    } catch (err) {
      showToast(err?.message || '退出失败');
    }
  });

  document.querySelectorAll('[data-workspace-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.workspaceTab;
      render();
      if (state.activeTab === 'admins' && state.caps.canManageAdmins) void loadAdminsData();
    });
  });

  document.getElementById('open-add-site-btn')?.addEventListener('click', openAddSiteModal);

  document.querySelectorAll('[data-review-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reviewFilter = btn.dataset.reviewFilter;
      render();
    });
  });

  document.getElementById('refresh-reviews-btn')?.addEventListener('click', () => void loadSubmissionsData(true));

  document.getElementById('admin-reviews-region')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-review-action]');
    if (!btn) return;
    const sub = state.submissions.find((s) => s.submissionId === btn.dataset.subId);
    if (!sub) return;
    state.modal = {
      type: 'review',
      submission: sub,
      decision: btn.dataset.reviewAction === 'approve' ? 'approved' : 'rejected',
      siteIdOverride: sub.siteId,
      reviewNote: '',
      error: null,
      submitting: false,
    };
    renderModalRoot();
  });

  const dateInput = document.getElementById('meta-verified-date');
  document.getElementById('set-today-btn')?.addEventListener('click', () => {
    const today = todayIsoDate();
    state.verifiedDate = today;
    if (dateInput) dateInput.value = today;
  });

  document.getElementById('save-date-btn')?.addEventListener('click', async () => {
    const val = (dateInput?.value || '').trim();
    if (!val) return showToast('请输入有效日期');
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

  document.getElementById('refresh-data-btn')?.addEventListener('click', () => void loadSitesData(true));

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const payload = { verifiedDate: state.verifiedDate, exportedAt: new Date().toISOString(), sites: state.sites };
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
    state.modal = { type: 'import', jsonText: '', dedupMode: 'skip', preview: null, error: null, importing: false };
    renderModalRoot();
  });

  document.querySelectorAll('[data-admin-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.siteFilter = btn.dataset.adminFilter;
      render();
    });
  });

  document.getElementById('admin-search-input')?.addEventListener('input', (e) => {
    state.siteQuery = e.target.value;
    const region = document.getElementById('admin-table-region');
    if (region) {
      const filtered = getFilteredSites();
      const canReorder = state.caps.canReorderSites && state.siteFilter === 'all' && state.siteQuery.trim() === '';
      region.innerHTML = `
        <div class="results-meta"><span>显示 ${filtered.length} / ${state.sites.length} 个已上架站点</span></div>
        ${renderAdminTable({ sites: filtered, totalCount: state.sites.length, canReorder, caps: state.caps, busyId: state.busyId })}
      `;
    }
  });

  document.getElementById('admin-search-clear')?.addEventListener('click', () => {
    state.siteQuery = '';
    render();
    document.getElementById('admin-search-input')?.focus();
  });

  document.getElementById('seed-builtin-btn')?.addEventListener('click', async () => {
    state.loadingSites = true;
    render();
    try {
      await bulkUpsertSites(BUILTIN_SITES);
      await saveSiteMeta('verified_date', BUILTIN_DATE);
      await loadSitesData(false);
      showToast(`已导入 ${BUILTIN_SITES.length} 个初始站点`);
    } catch (err) {
      state.sitesError = err?.message || '导入失败';
      state.loadingSites = false;
      render();
    }
  });

  document.getElementById('empty-add-site-btn')?.addEventListener('click', openAddSiteModal);

  document.getElementById('admin-table-region')?.addEventListener('click', async (e) => {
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
          models: [...(site.models || [])],
          tags: [...(site.tags || [])],
          tagInput: '',
          modelInput: '',
          idTouched: true,
        },
        error: null,
        saving: false,
      };
      renderModalRoot();
    } else if (action === 'delete' && state.caps.canDeleteSite) {
      state.modal = { type: 'delete', site, deleting: false, error: null };
      renderModalRoot();
    } else if (action === 'toggle-status') {
      const nextStatus = site.status === 'paused' ? 'active' : 'paused';
      state.busyId = id;
      render();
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
    } else if ((action === 'move-up' || action === 'move-down') && state.caps.canReorderSites) {
      const targetIdx = action === 'move-up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= state.sites.length) return;
      const reordered = [...state.sites];
      [reordered[idx], reordered[targetIdx]] = [reordered[targetIdx], reordered[idx]];
      state.busyId = id;
      render();
      try {
        await reorderSites(reordered.map((s) => s.id));
        state.sites = reordered.map((s, i) => ({ ...s, sortOrder: (i + 1) * 10 }));
        showToast('顺序已保存');
      } catch (err) {
        showToast(err?.message || '调整顺序失败');
      } finally {
        state.busyId = null;
        render();
      }
    }
  });

  document.getElementById('add-admin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    state.addAdminEmail = document.getElementById('add-admin-email')?.value?.trim() || '';
    state.addAdminRole = document.getElementById('add-admin-role')?.value || 'inspector';
    state.adminsError = null;
    state.addingAdmin = true;
    render();
    try {
      await setAdminRoleByEmail(state.addAdminEmail, state.addAdminRole);
      showToast(`已将 ${state.addAdminEmail} 设为 ${ROLE_LABELS[state.addAdminRole]}`);
      state.addAdminEmail = '';
      await loadAdminsData();
    } catch (err) {
      state.adminsError = err?.message || '设置管理员失败';
    } finally {
      state.addingAdmin = false;
      render();
    }
  });

  const adminsRegion = document.getElementById('admin-users-region');
  adminsRegion?.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-role-select]');
    if (!sel || sel.disabled) return;
    const uid = sel.dataset.roleSelect;
    const email = sel.dataset.email;
    const nextRole = sel.value;
    if (nextRole === sel.dataset.currentRole) return;
    state.busyAdminUid = uid;
    state.adminsError = null;
    render();
    try {
      await setAdminRoleByEmail(email, nextRole);
      showToast(`已将 ${email} 调整为 ${ROLE_LABELS[nextRole]}`);
      await loadAdminsData();
    } catch (err) {
      state.adminsError = err?.message || '调整角色失败';
    } finally {
      state.busyAdminUid = null;
      render();
    }
  });

  adminsRegion?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-role-action="remove-admin"]');
    if (!btn || btn.disabled) return;
    const uid = btn.dataset.userId;
    const email = btn.dataset.email;
    state.busyAdminUid = uid;
    state.adminsError = null;
    render();
    try {
      await removeAdminUser(uid);
      showToast(`已移除 ${email || uid} 的管理员权限`);
      await loadAdminsData();
    } catch (err) {
      state.adminsError = err?.message || '移除失败';
    } finally {
      state.busyAdminUid = null;
      render();
    }
  });
}

async function loadSitesData(notify = false) {
  state.loadingSites = true;
  state.sitesError = null;
  render();
  try {
    const data = await fetchPublicCatalog();
    state.sites = data.sites;
    if (data.verifiedDate) state.verifiedDate = data.verifiedDate;
    if (notify) showToast(`已同步 ${state.sites.length} 个站点`);
  } catch (err) {
    state.sitesError = err?.message || '加载失败';
  } finally {
    state.loadingSites = false;
    render();
  }
}

async function loadSubmissionsData(notify = false) {
  if (!state.caps.canViewReviews) return;
  state.loadingSubmissions = true;
  state.submissionsError = null;
  render();
  try {
    state.submissions = await fetchAllSubmissions();
    if (notify) showToast(`已刷新 ${state.submissions.length} 条投稿记录`);
  } catch (err) {
    state.submissionsError = err?.message || '加载投稿队列失败';
  } finally {
    state.loadingSubmissions = false;
    render();
  }
}

async function loadAdminsData() {
  if (!state.caps.canManageAdmins) return;
  state.loadingAdmins = true;
  state.adminsError = null;
  render();
  try {
    state.admins = await fetchAdminUsers();
  } catch (err) {
    state.adminsError = err?.message || '加载管理员列表失败';
  } finally {
    state.loadingAdmins = false;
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
  state.role = session.role;
  state.caps = session.caps;
  state.isAdmin = session.isAdmin;
  state.isSuperAdmin = session.isSuperAdmin;
  state.authError = session.error;
  state.authLoading = false;
  state.loginSubmitting = false;

  if (state.configured && state.user && state.caps.canAccessAdmin) {
    render();
    await Promise.all([
      loadSitesData(false),
      state.caps.canViewReviews ? loadSubmissionsData(false) : Promise.resolve(),
      state.caps.canManageAdmins ? loadAdminsData() : Promise.resolve(),
    ]);
    const hasPending = state.caps.canViewReviews && state.submissions.some((s) => s.reviewStatus === 'pending');
    state.activeTab = hasPending ? 'reviews' : 'sites';
    render();
  } else {
    render();
  }
}

document.addEventListener('keydown', (e) => {
  if (
    e.key === 'Escape' &&
    state.modal &&
    !state.modal.saving &&
    !state.modal.deleting &&
    !state.modal.importing &&
    !state.modal.submitting
  ) {
    state.modal = null;
    renderModalRoot();
  }
});

void refreshAuthAndData();