import './styles.css';
import './admin.css';
import {
  Send,
  ArrowLeft,
  LogOut,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  ExternalLink,
  UserPlus,
  LogIn,
  RefreshCw,
  FilePlus2,
  ListChecks,
  X,
} from 'lucide';
import {
  ROLE_LABELS,
  REVIEW_STATUS_LABELS,
  getRequiredReviewerLabel,
  normalizeSiteInput,
  normalizeStringList,
  slugifySiteId,
  validateSiteInput,
} from './model.js';
import {
  isSupabaseConfigured,
  getAuthSessionWithRole,
  signInWithEmailPassword,
  signUpWithEmailPassword,
  signOutAccount,
  submitSiteSubmission,
  fetchMySubmissions,
  withdrawSubmission,
} from './supabase.js';
import { iconSvg, escapeHtml, renderRolePill } from './admin-ui.js';

function createInitialDraft() {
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

const state = {
  authLoading: true,
  configured: isSupabaseConfigured,
  user: null,
  role: 'anon',
  isAdmin: false,
  isSuperAdmin: false,

  authMode: 'login', // 'login' | 'register'
  authEmail: '',
  authError: null,
  authSuccess: null,
  authSubmitting: false,

  activeTab: 'form', // 'form' | 'mine'
  draft: createInitialDraft(),
  formError: null,
  submitting: false,

  loadingMine: false,
  mineError: null,
  submissions: [],
  busySubId: null,
};

let toastTimer = null;

function showToast(message) {
  const el = document.getElementById('submit-toast');
  if (!el) return;
  el.innerHTML = `${iconSvg(Check, 15, 2.2)}<span>${escapeHtml(message)}</span>`;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2500);
}

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function renderRoleBadge(role) {
  return renderRolePill(role);
}

function renderReviewBadge(status) {
  if (status === 'approved') {
    return `<span class="pill pill-approved">${iconSvg(CheckCircle2, 11, 2.2)}${REVIEW_STATUS_LABELS.approved}</span>`;
  }
  if (status === 'rejected') {
    return `<span class="pill pill-rejected">${iconSvg(XCircle, 11, 2.2)}${REVIEW_STATUS_LABELS.rejected}</span>`;
  }
  return `<span class="pill pill-pending">${iconSvg(Clock, 11, 2.2)}${REVIEW_STATUS_LABELS.pending}</span>`;
}

function renderAuthScreen() {
  const isRegister = state.authMode === 'register';
  return `
    <div class="admin-auth-wrap">
      <header class="topbar">
        <div class="container topbar-inner">
          <div class="brand">
            <span class="brand-mark">${iconSvg(Send, 18, 2.2)}</span>
            <div class="brand-title-group">
              <h1 class="brand-title">投稿公益站</h1>
              <span class="verified-badge">需登录投稿</span>
            </div>
          </div>
          <div class="topbar-actions">
            <a class="btn" href="./">${iconSvg(ArrowLeft, 14, 2)}<span>返回首页</span></a>
          </div>
        </div>
      </header>

      <main class="admin-auth-main">
        <section class="auth-panel">
          <div class="auth-head">
            <span class="brand-mark">${iconSvg(isRegister ? UserPlus : LogIn, 18, 2.2)}</span>
            <div>
              <h2 class="auth-title">${isRegister ? '注册投稿账号' : '登录投稿账号'}</h2>
              <p class="auth-sub">${isRegister ? '注册后立即登录并提交公益站审核' : '登录后可提交公益站并查看审核进度'}</p>
            </div>
          </div>

          <div class="auth-mode-tabs" role="tablist">
            <button type="button" class="auth-mode-btn ${!isRegister ? 'is-active' : ''}" data-auth-mode="login">登录</button>
            <button type="button" class="auth-mode-btn ${isRegister ? 'is-active' : ''}" data-auth-mode="register">注册新账号</button>
          </div>

          ${state.authError ? `<div class="alert alert-danger" role="alert">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(state.authError)}</span></div>` : ''}
          ${state.authSuccess ? `<div class="alert alert-info" role="status">${iconSvg(Check, 15, 2)}<span>${escapeHtml(state.authSuccess)}</span></div>` : ''}

          <form id="user-auth-form">
            <div class="form-field">
              <label class="form-label" for="auth-email">邮箱</label>
              <input class="input" id="auth-email" type="email" autocomplete="username" required placeholder="you@example.com" value="${escapeHtml(state.authEmail)}" />
            </div>
            <div class="form-field">
              <label class="form-label" for="auth-password">
                <span>密码</span>
                ${isRegister ? '<span class="form-hint">至少 6 位</span>' : ''}
              </label>
              <input class="input" id="auth-password" type="password" autocomplete="${isRegister ? 'new-password' : 'current-password'}" required minlength="6" placeholder="请输入密码" />
            </div>
            ${
              isRegister
                ? `
              <div class="form-field">
                <label class="form-label" for="auth-password-confirm">确认密码</label>
                <input class="input" id="auth-password-confirm" type="password" autocomplete="new-password" required minlength="6" placeholder="再次输入密码" />
              </div>
            `
                : ''
            }
            <button type="submit" class="btn btn-primary" style="width: 100%; height: 38px; margin-top: 6px;" ${state.authSubmitting ? 'disabled' : ''}>
              ${state.authSubmitting ? iconSvg(Loader2, 15, 2, 'spin') : iconSvg(isRegister ? UserPlus : LogIn, 15, 2)}
              <span>${state.authSubmitting ? '处理中...' : isRegister ? '注册并登录' : '登录'}</span>
            </button>
          </form>
        </section>
      </main>
    </div>
    <div id="submit-toast" class="toast" role="status" aria-live="polite"></div>
  `;
}

function renderSubmissionForm() {
  const d = state.draft;
  const links = d.links?.length ? d.links : [{ label: '邀请链接', url: '', channel: 'web' }];
  const tags = Array.isArray(d.tags) ? d.tags : [];
  const models = Array.isArray(d.models) ? d.models : [];
  const tagChipsHtml = tags
    .map((t, idx) => `<span class="editable-chip"><span>${escapeHtml(t)}</span><button type="button" class="editable-chip-remove" data-sub-remove-tag="${idx}" title="移除标签" aria-label="移除标签 ${escapeHtml(t)}">${iconSvg(X, 11, 2.2)}</button></span>`)
    .join('');
  const modelChipsHtml = models
    .map((m, idx) => `<span class="editable-chip is-mono"><span>${escapeHtml(m)}</span><button type="button" class="editable-chip-remove" data-sub-remove-model="${idx}" title="移除模型 ID" aria-label="移除模型 ${escapeHtml(m)}">${iconSvg(X, 11, 2.2)}</button></span>`)
    .join('');

  const roleNotice =
    state.role !== 'user' && state.role !== 'super_admin'
      ? `<div class="alert alert-info">${iconSvg(ShieldCheck, 15, 2)}<span>当前为 ${escapeHtml(ROLE_LABELS[state.role])} 身份：提交的新公益站需由 ${escapeHtml(getRequiredReviewerLabel(state.role))} 审核通过后才会显示到前台。</span></div>`
      : state.role === 'super_admin'
        ? `<div class="alert alert-info">${iconSvg(ShieldCheck, 15, 2)}<span>当前为超级管理员身份：你也可以直接在 <a href="./admin.html" style="text-decoration: underline; font-weight: 600;">管理后台</a> 直接上架站点。</span></div>`
        : '';

  const linksHtml = links
    .map(
      (link, idx) => `
      <div class="link-editor-row" data-sub-link-idx="${idx}">
        <input type="text" class="input" data-sub-link-field="label" placeholder="标签（如 邀请链接）" value="${escapeHtml(link.label)}" />
        <input type="url" class="input" data-sub-link-field="url" placeholder="https://..." value="${escapeHtml(link.url)}" />
        <select class="select" data-sub-link-field="channel" aria-label="渠道类型">
          <option value="web" ${link.channel === 'web' ? 'selected' : ''}>网页</option>
          <option value="telegram" ${link.channel === 'telegram' ? 'selected' : ''}>TG</option>
        </select>
        <button type="button" class="btn btn-icon btn-danger-ghost" data-sub-remove-link="${idx}" title="删除此链接" aria-label="删除此链接" ${links.length <= 1 ? 'disabled' : ''}>
          ${iconSvg(Trash2, 14, 2)}
        </button>
      </div>
    `
    )
    .join('');

  return `
    <section class="submit-form-panel">
      ${roleNotice}
      ${state.formError ? `<div class="alert alert-danger" role="alert">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(state.formError)}</span></div>` : ''}

      <form id="submit-site-form">
        <div class="form-grid-2">
          <div class="form-field">
            <label class="form-label" for="sub-name">公益站名称 *</label>
            <input class="input" id="sub-name" required placeholder="例如 贾维斯 / OmniAI" value="${escapeHtml(d.name)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="sub-id">
              <span>站点标识 ID *</span>
              <span class="form-hint">自动生成，可微调（小写字母/数字/-）</span>
            </label>
            <input class="input" id="sub-id" required placeholder="例如 my-site" value="${escapeHtml(d.id)}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-field">
            <span class="form-label">站点分类</span>
            <div class="segmented" role="group" aria-label="站点分类">
              <button type="button" class="segmented-btn ${d.category === 'api' ? 'is-active' : ''}" data-sub-category="api" style="flex: 1;">API 站</button>
              <button type="button" class="segmented-btn ${d.category === 'image' ? 'is-active' : ''}" data-sub-category="image" style="flex: 1;">生图</button>
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="sub-subtitle">备注说明（选填）</label>
            <input class="input" id="sub-subtitle" placeholder="例如 额度24小时到期 / 需进TG群领码" value="${escapeHtml(d.subtitle)}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-field">
            <span class="form-label">每日签到</span>
            <label class="checkbox-row">
              <input type="checkbox" id="sub-has-checkin" ${d.hasCheckin ? 'checked' : ''} />
              <span>支持每日签到</span>
            </label>
          </div>
          <div class="form-field">
            <label class="form-label" for="sub-checkin-highlight">签到简标</label>
            <input class="input" id="sub-checkin-highlight" placeholder="例如 +$100/天 或 无" value="${escapeHtml(d.checkinHighlight)}" />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-field">
            <label class="form-label" for="sub-daily-checkin">每日签到详情</label>
            <input class="input" id="sub-daily-checkin" placeholder="例如 每日登录签到 $25/天" value="${escapeHtml(d.dailyCheckin)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="sub-checkin-score">
              <span>签到参考数值</span>
              <span class="form-hint">用于排序（填数字，如 100）</span>
            </label>
            <input class="input" id="sub-checkin-score" type="number" min="0" step="1" value="${escapeHtml(d.checkinScore)}" ${!d.hasCheckin ? 'disabled' : ''} />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-field">
            <label class="form-label" for="sub-concurrency">并发限制说明</label>
            <input class="input" id="sub-concurrency" placeholder="例如 5 或 未标明" value="${escapeHtml(d.concurrency)}" />
          </div>
          <div class="form-field">
            <label class="form-label" for="sub-concurrency-val">
              <span>并发数值（选填）</span>
              <span class="form-hint">留空表示未标明</span>
            </label>
            <input class="input" id="sub-concurrency-val" type="number" min="0" step="1" placeholder="留空或填整数" value="${d.concurrencyValue === null || d.concurrencyValue === undefined ? '' : escapeHtml(d.concurrencyValue)}" />
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="sub-signup-bonus">注册送</label>
          <textarea class="textarea" id="sub-signup-bonus" placeholder="例如 注册送 $50，经邀请链接额外送 $50">${escapeHtml(d.signupBonus)}</textarea>
        </div>

        <div class="form-field">
          <label class="form-label" for="sub-invite-reward">邀请奖励</label>
          <textarea class="textarea" id="sub-invite-reward" placeholder="例如 邀请人与好友各得 $50">${escapeHtml(d.inviteReward)}</textarea>
        </div>

        <div class="form-field">
          <label class="form-label" for="sub-tag-input">
            <span>标签（选填，已添加 ${tags.length} 个）</span>
            <span class="form-hint">回车或逗号分隔批量添加，如 高并发、Claude、稳定</span>
          </label>
          <div class="chip-editor-row">
            <input class="input" id="sub-tag-input" placeholder="输入标签后按回车或点添加..." value="${escapeHtml(d.tagInput || '')}" />
            <button type="button" class="btn" id="sub-add-tag-btn" style="height: 36px;">${iconSvg(Plus, 13, 2)}<span>添加</span></button>
          </div>
          ${tags.length > 0 ? `<div class="chip-editor-list">${tagChipsHtml}</div>` : ''}
        </div>

        <div class="form-field">
          <label class="form-label" for="sub-model-input">
            <span>支持模型 ID（选填，已添加 ${models.length} 个）</span>
            <span class="form-hint">支持粘贴逗号/换行分隔的模型 ID，用户点击卡片可查看完整列表</span>
          </label>
          <div class="chip-editor-row">
            <input class="input textarea-mono" id="sub-model-input" placeholder="例如 claude-sonnet-4-5, gpt-5, gemini-2.5-pro" value="${escapeHtml(d.modelInput || '')}" />
            <button type="button" class="btn" id="sub-add-model-btn" style="height: 36px;">${iconSvg(Plus, 13, 2)}<span>添加</span></button>
          </div>
          ${models.length > 0 ? `<div class="chip-editor-list">${modelChipsHtml}</div>` : ''}
        </div>

        <div class="links-section">
          <div class="links-section-head">
            <span class="form-label">邀请 / 注册链接 *</span>
            <button type="button" class="btn" id="sub-add-link-btn" style="height: 28px; padding: 0 9px; font-size: 12px;">
              ${iconSvg(Plus, 13, 2)}<span>添加链接</span>
            </button>
          </div>
          <div class="links-editor-list">${linksHtml}</div>
        </div>

        <div class="form-field" style="margin-top: 14px;">
          <label class="form-label" for="sub-note">给审核员的补充说明（选填，不公开展示）</label>
          <input class="input" id="sub-note" placeholder="例如 实测可用模型、验证截图链接或注意事项" value="${escapeHtml(d.submitterNote)}" />
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px;">
          <button type="submit" class="btn btn-primary" style="height: 38px; padding: 0 18px;" ${state.submitting ? 'disabled' : ''}>
            ${state.submitting ? iconSvg(Loader2, 15, 2, 'spin') : iconSvg(Send, 14, 2)}
            <span>${state.submitting ? '提交中...' : '提交审核'}</span>
          </button>
        </div>
      </form>
    </section>
  `;
}

function renderMySubmissions() {
  if (state.loadingMine && state.submissions.length === 0) {
    return `
      <div class="empty-state">
        <div>${iconSvg(Loader2, 24, 2, 'spin')}</div>
        <p>正在加载我的投稿记录...</p>
      </div>
    `;
  }

  if (state.mineError) {
    return `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(state.mineError)}</span></div>`;
  }

  if (state.submissions.length === 0) {
    return `
      <div class="empty-state">
        <div>${iconSvg(FilePlus2, 24, 1.8)}</div>
        <p>还没有投稿记录</p>
        <button type="button" class="btn btn-primary" id="goto-submit-form-btn">
          ${iconSvg(Plus, 14, 2)}<span>立即投稿公益站</span>
        </button>
      </div>
    `;
  }

  const cards = state.submissions
    .map((sub) => {
      const isPending = sub.reviewStatus === 'pending';
      const isBusy = state.busySubId === sub.submissionId;
      const linksHtml = (sub.links || [])
        .map(
          (l) => `
          <a class="link-url" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 4px; margin-right: 12px;">
            ${iconSvg(ExternalLink, 12, 2)}<span>${escapeHtml(l.label)}: ${escapeHtml(l.url)}</span>
          </a>
        `
        )
        .join('');

      return `
        <article class="submission-card">
          <div class="submission-head">
            <div>
              <div class="card-title-row">
                <h3 class="card-title">${escapeHtml(sub.name)}</h3>
                ${renderReviewBadge(sub.reviewStatus)}
                ${sub.submittedByRole !== 'user' ? `<span class="pill pill-admin-role">需 ${escapeHtml(getRequiredReviewerLabel(sub.submittedByRole))} 审核</span>` : ''}
              </div>
              <div class="submission-meta">
                <span>ID: <code>${escapeHtml(sub.siteId)}</code></span>
                <span>提交于 ${escapeHtml(formatTime(sub.createdAt))}</span>
                ${sub.reviewedAt ? `<span>审核于 ${escapeHtml(formatTime(sub.reviewedAt))}</span>` : ''}
              </div>
            </div>
            <span class="checkin-tag ${sub.hasCheckin ? 'has-value' : ''}">${escapeHtml(sub.checkinHighlight)}</span>
          </div>

          <div class="submission-body">
            <dl class="spec-list">
              <dt class="spec-label">每日签到</dt>
              <dd class="spec-value">${escapeHtml(sub.dailyCheckin)}</dd>
              <dt class="spec-label">注册送</dt>
              <dd class="spec-value">${escapeHtml(sub.signupBonus)}</dd>
              <dt class="spec-label">邀请奖励</dt>
              <dd class="spec-value">${escapeHtml(sub.inviteReward)}</dd>
              <dt class="spec-label">并发限制</dt>
              <dd class="spec-value">${escapeHtml(sub.concurrency)}</dd>
              ${(sub.tags || []).length ? `<dt class="spec-label">标签</dt><dd class="spec-value"><div class="tag-list-inline">${sub.tags.map((t) => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('')}</div></dd>` : ''}
              ${(sub.models || []).length ? `<dt class="spec-label">支持模型</dt><dd class="spec-value">共 ${sub.models.length} 个：${escapeHtml(sub.models.slice(0, 8).join(', '))}${sub.models.length > 8 ? ' ...' : ''}</dd>` : ''}
              <dt class="spec-label">链接</dt>
              <dd class="spec-value">${linksHtml}</dd>
            </dl>
            ${
              sub.reviewNote
                ? `<div class="review-note-box ${sub.reviewStatus === 'rejected' ? 'is-rejected' : ''}">审核意见：${escapeHtml(sub.reviewNote)}</div>`
                : ''
            }
          </div>

          ${
            isPending
              ? `
            <div class="submission-foot">
              <span style="font-size: 12px; color: var(--text-muted);">等待 ${escapeHtml(getRequiredReviewerLabel(sub.submittedByRole))} 审核通过后上架</span>
              <button type="button" class="btn btn-danger-ghost" style="height: 30px; font-size: 12px;" data-withdraw-id="${escapeHtml(sub.submissionId)}" ${isBusy ? 'disabled' : ''}>
                ${iconSvg(Trash2, 13, 2)}<span>${isBusy ? '撤回中...' : '撤回投稿'}</span>
              </button>
            </div>
          `
              : ''
          }
        </article>
      `;
    })
    .join('');

  return `<div class="submission-list">${cards}</div>`;
}

function render() {
  const app = document.getElementById('submit-app');
  if (!app) return;

  if (!state.configured) {
    app.innerHTML = `
      <div class="admin-auth-wrap">
        <main class="admin-auth-main">
          <section class="auth-panel">
            <h2 class="auth-title">暂未接入数据库</h2>
            <p class="auth-sub" style="margin: 8px 0 16px;">请先配置 Supabase 环境变量后再开启投稿功能。</p>
            <a class="btn btn-primary" href="./">${iconSvg(ArrowLeft, 14, 2)}<span>返回首页</span></a>
          </section>
        </main>
      </div>
    `;
    return;
  }

  if (state.authLoading) {
    app.innerHTML = `
      <div class="admin-auth-wrap">
        <main class="admin-auth-main">
          <section class="auth-panel" style="text-align: center; padding: 36px 24px;">
            <div>${iconSvg(Loader2, 24, 2, 'spin')}</div>
            <p style="margin: 12px 0 0; color: var(--text-muted);">正在检查登录状态...</p>
          </section>
        </main>
      </div>
    `;
    return;
  }

  if (!state.user) {
    app.innerHTML = renderAuthScreen();
    bindAuthEvents();
    return;
  }

  const pendingCount = state.submissions.filter((s) => s.reviewStatus === 'pending').length;

  app.innerHTML = `
    <header class="topbar">
      <div class="container topbar-inner">
        <div class="brand">
          <span class="brand-mark">${iconSvg(Send, 18, 2.2)}</span>
          <div class="brand-title-group">
            <h1 class="brand-title">投稿公益站</h1>
            ${renderRoleBadge(state.role)}
          </div>
        </div>
        <div class="topbar-actions">
          <span class="admin-user-pill" title="${escapeHtml(state.user.email || '')}">${escapeHtml(state.user.email || '')}</span>
          ${state.isAdmin ? `<a class="btn" href="./admin.html">${iconSvg(ShieldCheck, 14, 2)}<span>管理后台</span></a>` : ''}
          <a class="btn" href="./">${iconSvg(ArrowLeft, 14, 2)}<span>前台首页</span></a>
          <button type="button" class="btn btn-icon" id="sub-signout-btn" title="退出登录" aria-label="退出登录">
            ${iconSvg(LogOut, 15, 2)}
          </button>
        </div>
      </div>
    </header>

    <section class="workspace-tabs-band">
      <div class="container" style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
        <div class="workspace-tabs" role="tablist">
          <button type="button" class="workspace-tab ${state.activeTab === 'form' ? 'is-active' : ''}" data-sub-tab="form">
            ${iconSvg(FilePlus2, 15, 2)}<span>提交公益站</span>
          </button>
          <button type="button" class="workspace-tab ${state.activeTab === 'mine' ? 'is-active' : ''}" data-sub-tab="mine">
            ${iconSvg(ListChecks, 15, 2)}<span>我的投稿</span>
            <span class="tab-badge ${pendingCount > 0 ? 'is-pending' : ''}">${state.submissions.length}</span>
          </button>
        </div>
        ${
          state.activeTab === 'mine'
            ? `<button type="button" class="btn" id="refresh-mine-btn" style="height: 30px; font-size: 12px;">${iconSvg(RefreshCw, 13, 2)}<span>刷新</span></button>`
            : ''
        }
      </div>
    </section>

    <main class="main-content">
      <div class="container">
        ${state.activeTab === 'form' ? renderSubmissionForm() : renderMySubmissions()}
      </div>
    </main>

    <div id="submit-toast" class="toast" role="status" aria-live="polite"></div>
  `;

  bindWorkspaceEvents();
}

function bindAuthEvents() {
  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.authMode = btn.dataset.authMode;
      state.authError = null;
      state.authSuccess = null;
      render();
    });
  });

  document.getElementById('user-auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email')?.value?.trim() || '';
    const password = document.getElementById('auth-password')?.value || '';
    state.authEmail = email;
    state.authError = null;
    state.authSuccess = null;

    if (state.authMode === 'register') {
      const confirmPwd = document.getElementById('auth-password-confirm')?.value || '';
      if (password !== confirmPwd) {
        state.authError = '两次输入的密码不一致。';
        render();
        return;
      }
      if (password.length < 6) {
        state.authError = '密码长度至少 6 位。';
        render();
        return;
      }
    }

    state.authSubmitting = true;
    render();

    try {
      if (state.authMode === 'register') {
        const res = await signUpWithEmailPassword(email, password);
        if (res.needsEmailConfirm) {
          state.authSubmitting = false;
          state.authMode = 'login';
          state.authSuccess = '注册成功！请先前往邮箱点击确认链接，然后返回登录。';
          render();
          return;
        }
        await refreshSessionAndMine();
        showToast('注册成功，已自动登录');
      } else {
        await signInWithEmailPassword(email, password);
        await refreshSessionAndMine();
        showToast('登录成功');
      }
    } catch (err) {
      state.authSubmitting = false;
      state.authError = err?.message || '操作失败，请检查输入';
      render();
    }
  });
}

function syncDraftFromForm() {
  const form = document.getElementById('submit-site-form');
  if (!form) return;
  const d = state.draft;
  d.name = form.querySelector('#sub-name')?.value ?? d.name;
  d.id = form.querySelector('#sub-id')?.value ?? d.id;
  d.subtitle = form.querySelector('#sub-subtitle')?.value ?? d.subtitle;
  d.hasCheckin = Boolean(form.querySelector('#sub-has-checkin')?.checked);
  d.checkinHighlight = form.querySelector('#sub-checkin-highlight')?.value ?? '';
  d.dailyCheckin = form.querySelector('#sub-daily-checkin')?.value ?? '';
  d.checkinScore = form.querySelector('#sub-checkin-score')?.value ?? '0';
  d.concurrency = form.querySelector('#sub-concurrency')?.value ?? '';
  const concRaw = form.querySelector('#sub-concurrency-val')?.value ?? '';
  d.concurrencyValue = concRaw === '' ? null : concRaw;
  d.signupBonus = form.querySelector('#sub-signup-bonus')?.value ?? '';
  d.inviteReward = form.querySelector('#sub-invite-reward')?.value ?? '';
  d.submitterNote = form.querySelector('#sub-note')?.value ?? '';
  d.tagInput = form.querySelector('#sub-tag-input')?.value ?? '';
  d.modelInput = form.querySelector('#sub-model-input')?.value ?? '';

  const rows = [...form.querySelectorAll('[data-sub-link-idx]')];
  d.links = rows.map((row) => ({
    label: row.querySelector('[data-sub-link-field="label"]')?.value ?? '',
    url: row.querySelector('[data-sub-link-field="url"]')?.value ?? '',
    channel: row.querySelector('[data-sub-link-field="channel"]')?.value ?? 'web',
  }));
}

function bindWorkspaceEvents() {
  document.getElementById('sub-signout-btn')?.addEventListener('click', async () => {
    await signOutAccount();
    state.user = null;
    state.role = 'anon';
    state.isAdmin = false;
    state.isSuperAdmin = false;
    state.submissions = [];
    render();
  });

  document.querySelectorAll('[data-sub-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.activeTab === 'form') syncDraftFromForm();
      state.activeTab = btn.dataset.subTab;
      render();
      if (state.activeTab === 'mine') void loadMySubmissions();
    });
  });

  document.getElementById('refresh-mine-btn')?.addEventListener('click', () => {
    void loadMySubmissions(true);
  });

  document.getElementById('goto-submit-form-btn')?.addEventListener('click', () => {
    state.activeTab = 'form';
    render();
  });

  document.querySelectorAll('[data-withdraw-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const subId = btn.dataset.withdrawId;
      state.busySubId = subId;
      render();
      try {
        await withdrawSubmission(subId);
        await loadMySubmissions(false);
        showToast('已撤回该投稿');
      } catch (err) {
        showToast(err?.message || '撤回失败');
      } finally {
        state.busySubId = null;
        render();
      }
    });
  });

  const form = document.getElementById('submit-site-form');
  if (!form) return;

  const nameInput = form.querySelector('#sub-name');
  const idInput = form.querySelector('#sub-id');
  idInput?.addEventListener('input', () => {
    state.draft.idTouched = idInput.value.trim().length > 0;
  });
  nameInput?.addEventListener('input', () => {
    if (!state.draft.idTouched && idInput) {
      const autoId = slugifySiteId(nameInput.value);
      idInput.value = autoId;
      state.draft.id = autoId;
    }
  });

  form.querySelectorAll('[data-sub-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm();
      state.draft.category = btn.dataset.subCategory;
      render();
    });
  });

  form.querySelector('#sub-has-checkin')?.addEventListener('change', (e) => {
    syncDraftFromForm();
    state.draft.hasCheckin = e.target.checked;
    if (!e.target.checked) {
      state.draft.checkinScore = 0;
      if (!state.draft.checkinHighlight) state.draft.checkinHighlight = '无';
      if (!state.draft.dailyCheckin) state.draft.dailyCheckin = '无';
    }
    render();
  });

  const commitSubTags = () => {
    syncDraftFromForm();
    const extra = normalizeStringList(state.draft.tagInput || '', { maxLength: 32, maxItems: 30 });
    if (extra.length > 0) {
      state.draft.tags = normalizeStringList([...(state.draft.tags || []), ...extra], { maxLength: 32, maxItems: 30 });
      state.draft.tagInput = '';
    }
  };
  const commitSubModels = () => {
    syncDraftFromForm();
    const extra = normalizeStringList(state.draft.modelInput || '', { maxLength: 120, maxItems: 300 });
    if (extra.length > 0) {
      state.draft.models = normalizeStringList([...(state.draft.models || []), ...extra], { maxLength: 120, maxItems: 300 });
      state.draft.modelInput = '';
    }
  };

  form.querySelector('#sub-add-tag-btn')?.addEventListener('click', () => {
    commitSubTags();
    render();
    document.getElementById('sub-tag-input')?.focus();
  });
  form.querySelector('#sub-tag-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitSubTags();
      render();
      document.getElementById('sub-tag-input')?.focus();
    }
  });
  form.querySelectorAll('[data-sub-remove-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm();
      const idx = Number(btn.dataset.subRemoveTag);
      state.draft.tags = (state.draft.tags || []).filter((_, i) => i !== idx);
      render();
    });
  });

  form.querySelector('#sub-add-model-btn')?.addEventListener('click', () => {
    commitSubModels();
    render();
    document.getElementById('sub-model-input')?.focus();
  });
  form.querySelector('#sub-model-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitSubModels();
      render();
      document.getElementById('sub-model-input')?.focus();
    }
  });
  form.querySelectorAll('[data-sub-remove-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm();
      const idx = Number(btn.dataset.subRemoveModel);
      state.draft.models = (state.draft.models || []).filter((_, i) => i !== idx);
      render();
    });
  });

  form.querySelector('#sub-add-link-btn')?.addEventListener('click', () => {
    syncDraftFromForm();
    state.draft.links.push({ label: '邀请链接', url: '', channel: 'web' });
    render();
  });

  form.querySelectorAll('[data-sub-remove-link]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm();
      const idx = Number(btn.dataset.subRemoveLink);
      if (state.draft.links.length > 1) {
        state.draft.links.splice(idx, 1);
        render();
      }
    });
  });

  form.querySelectorAll('[data-sub-link-field="url"]').forEach((urlInput) => {
    urlInput.addEventListener('change', () => {
      const row = urlInput.closest('[data-sub-link-idx]');
      const sel = row?.querySelector('[data-sub-link-field="channel"]');
      if (sel && /^https?:\/\/(t\.me|telegram\.me)\//i.test(urlInput.value.trim())) {
        sel.value = 'telegram';
      }
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    commitSubTags();
    commitSubModels();
    const normalized = normalizeSiteInput(state.draft);
    const check = validateSiteInput(normalized);
    if (!check.ok) {
      state.formError = check.errors[0];
      render();
      return;
    }

    state.formError = null;
    state.submitting = true;
    render();

    try {
      await submitSiteSubmission(normalized, state.draft.submitterNote);
      state.draft = createInitialDraft();
      state.submitting = false;
      state.activeTab = 'mine';
      await loadMySubmissions(false);
      showToast(`投稿成功，等待 ${getRequiredReviewerLabel(state.role)} 审核`);
    } catch (err) {
      state.submitting = false;
      state.formError = err?.message || '提交失败';
      render();
    }
  });
}

async function loadMySubmissions(notify = false) {
  if (!state.user) return;
  state.loadingMine = true;
  state.mineError = null;
  render();
  try {
    state.submissions = await fetchMySubmissions(state.user.id);
    if (notify) showToast(`已同步 ${state.submissions.length} 条投稿记录`);
  } catch (err) {
    state.mineError = err?.message || '加载失败';
  } finally {
    state.loadingMine = false;
    render();
  }
}

async function refreshSessionAndMine() {
  state.authLoading = true;
  render();
  const s = await getAuthSessionWithRole();
  state.configured = s.configured;
  state.user = s.user;
  state.role = s.role;
  state.isAdmin = s.isAdmin;
  state.isSuperAdmin = s.isSuperAdmin;
  state.authLoading = false;
  state.authSubmitting = false;

  if (state.user) {
    await loadMySubmissions(false);
  } else {
    render();
  }
}

void refreshSessionAndMine();