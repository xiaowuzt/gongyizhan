import {
  createElement,
  ShieldCheck,
  LogOut,
  ArrowLeft,
  Plus,
  RefreshCw,
  Upload,
  ArrowUp,
  ArrowDown,
  Pencil,
  Trash2,
  Power,
  ExternalLink,
  Copy,
  Check,
  Database,
  AlertTriangle,
  Search,
  Send,
  Sparkles,
  Loader2,
  Clock,
  CheckCircle2,
  XCircle,
  Lock,
  UserPlus,
} from 'lucide';
import {
  ADMIN_ROLES,
  canManageTargetAdmin,
  canReviewerHandleSubmission,
  getAssignableRoles,
  getRequiredReviewerLabel,
  normalizeRole,
  REVIEW_STATUS_LABELS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
} from './model.js';

export function iconSvg(iconDef, size = 15, strokeWidth = 2, className = '') {
  const attrs = { width: size, height: size, 'stroke-width': strokeWidth, 'aria-hidden': 'true' };
  if (className) attrs.class = className;
  return createElement(iconDef, attrs).outerHTML;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTime(iso) {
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

export function renderRolePill(role) {
  const r = normalizeRole(role);
  const cls =
    r === 'super_admin'
      ? 'pill-super'
      : r === 'senior_admin'
        ? 'pill-senior'
        : r === 'reviewer'
          ? 'pill-reviewer'
          : r === 'inspector'
            ? 'pill-inspector'
            : 'pill-user-role';
  return `<span class="pill ${cls}">${escapeHtml(ROLE_LABELS[r] || r)}</span>`;
}

export function renderAuthTopbar(subtitle = '管理后台') {
  return `
    <header class="topbar">
      <div class="container topbar-inner">
        <div class="brand">
          <span class="brand-mark">${iconSvg(ShieldCheck, 18, 2.2)}</span>
          <div class="brand-title-group">
            <h1 class="brand-title">公益站管理后台</h1>
            <span class="verified-badge">${escapeHtml(subtitle)}</span>
          </div>
        </div>
        <div class="topbar-actions">
          <a class="btn" href="./submit.html">${iconSvg(Send, 14, 2)}<span>投稿页</span></a>
          <a class="btn" href="./">${iconSvg(ArrowLeft, 14, 2)}<span>返回前台</span></a>
        </div>
      </div>
    </header>
  `;
}

export function renderNotConfiguredView() {
  return `
    <div class="admin-auth-wrap">
      ${renderAuthTopbar('未接入数据库')}
      <main class="admin-auth-main">
        <section class="auth-panel auth-panel-wide">
          <div class="auth-head">
            <span class="brand-mark">${iconSvg(Database, 18, 2.2)}</span>
            <div>
              <h2 class="auth-title">尚未配置 Supabase 连接</h2>
              <p class="auth-sub">构建环境缺少公开连接变量，后台已锁定写入。</p>
            </div>
          </div>
          <div class="alert alert-warning">
            ${iconSvg(AlertTriangle, 16, 2)}
            <div>请配置 <code>VITE_SUPABASE_URL</code> 与 <code>VITE_SUPABASE_ANON_KEY</code>，并在 Supabase 执行 <code>supabase/schema.sql</code>。</div>
          </div>
          <a class="btn btn-primary" href="./">${iconSvg(ArrowLeft, 14, 2)}<span>返回前台首页</span></a>
        </section>
      </main>
    </div>
  `;
}

export function renderLoginView({ email, error, submitting }) {
  return `
    <div class="admin-auth-wrap">
      ${renderAuthTopbar('管理员登录')}
      <main class="admin-auth-main">
        <section class="auth-panel">
          <div class="auth-head">
            <span class="brand-mark">${iconSvg(ShieldCheck, 18, 2.2)}</span>
            <div>
              <h2 class="auth-title">管理员登录</h2>
              <p class="auth-sub">支持 L1 巡检员至 L4 超级管理员登录</p>
            </div>
          </div>
          ${error ? `<div class="alert alert-danger" role="alert">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
          <form id="login-form">
            <div class="form-field">
              <label class="form-label" for="login-email">邮箱</label>
              <input class="input" id="login-email" name="email" type="email" autocomplete="username" required placeholder="admin@example.com" value="${escapeHtml(email)}" />
            </div>
            <div class="form-field">
              <label class="form-label" for="login-password">密码</label>
              <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" required placeholder="请输入密码" />
            </div>
            <button type="submit" class="btn btn-primary" style="width: 100%; height: 38px; margin-top: 6px;" ${submitting ? 'disabled' : ''}>
              ${submitting ? iconSvg(Loader2, 15, 2, 'spin') : iconSvg(ShieldCheck, 15, 2)}
              <span>${submitting ? '登录中...' : '登录后台'}</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  `;
}

export function renderUnauthorizedView({ user, error }) {
  const email = user?.email || '';
  const userId = user?.id || '';
  const grantSql = `insert into public.admin_users (user_id, email, role)\nvalues ('${userId}', '${email.replace(/'/g, "''")}', 'reviewer')\non conflict (user_id) do update set role = excluded.role;`;

  return `
    <div class="admin-auth-wrap">
      ${renderAuthTopbar('普通用户账号')}
      <main class="admin-auth-main">
        <section class="auth-panel auth-panel-wide">
          <div class="auth-head">
            <span class="brand-mark">${iconSvg(AlertTriangle, 18, 2.2)}</span>
            <div>
              <h2 class="auth-title">当前账号无管理后台权限</h2>
              <p class="auth-sub">${escapeHtml(email || userId)}</p>
            </div>
          </div>
          ${error ? `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
          <div class="alert alert-info">
            ${iconSvg(Database, 15, 2)}
            <div>普通注册用户可前往 <a href="./submit.html" style="text-decoration: underline; font-weight: 600;">投稿页面</a> 提交公益站。若需授予管理员权限，请由 L3/L4 管理员在后台「管理员分级」中任命，或在 SQL Editor 执行下方语句。</div>
          </div>
          <pre class="code-block" id="grant-sql-text">${escapeHtml(grantSql)}</pre>
          <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <a class="btn btn-primary" href="./submit.html">${iconSvg(Send, 14, 2)}<span>去投稿公益站</span></a>
            <button type="button" class="btn" id="copy-grant-sql-btn">${iconSvg(Copy, 14, 2)}<span>复制授权 SQL</span></button>
            <button type="button" class="btn" id="recheck-admin-btn">${iconSvg(RefreshCw, 14, 2)}<span>重新检测</span></button>
            <button type="button" class="btn btn-danger-ghost" id="signout-btn">${iconSvg(LogOut, 14, 2)}<span>退出登录</span></button>
          </div>
        </section>
      </main>
    </div>
  `;
}

function renderSiteBadges(site) {
  const badges = [];
  if (site.status === 'paused') badges.push(`<span class="pill pill-paused">${iconSvg(AlertTriangle, 11, 2.2)}拉闸中</span>`);
  else badges.push(`<span class="pill pill-active">可用</span>`);
  if (site.category === 'image') badges.push(`<span class="pill pill-image">${iconSvg(Sparkles, 11, 2.2)}生图</span>`);
  if ((site.links || []).some((l) => l.channel === 'telegram')) badges.push(`<span class="pill pill-tg">${iconSvg(Send, 11, 2.2)}TG</span>`);
  return badges.join('');
}

export function renderAdminTable({ sites, totalCount, canReorder, caps, busyId }) {
  if (totalCount === 0) {
    return `
      <div class="empty-state">
        <div>${iconSvg(Database, 26, 1.8)}</div>
        <p>数据库里还没有已上架的站点</p>
        <div style="display: inline-flex; gap: 10px; flex-wrap: wrap; justify-content: center;">
          ${caps.canBulkImport ? `<button type="button" class="btn btn-primary" id="seed-builtin-btn">${iconSvg(Upload, 14, 2)}<span>导入内置 12 个初始站点</span></button>` : ''}
          ${caps.canDirectCreateSite || caps.canSubmitNewSite ? `<button type="button" class="btn" id="empty-add-site-btn">${iconSvg(Plus, 14, 2)}<span>${caps.canDirectCreateSite ? '直接新增站点' : '提交新公益站审核'}</span></button>` : ''}
        </div>
      </div>
    `;
  }

  if (sites.length === 0) {
    return `<div class="empty-state"><div>${iconSvg(Search, 24, 1.8)}</div><p>当前筛选条件下没有匹配的站点</p></div>`;
  }

  const rows = sites
    .map((site, idx) => {
      const isPaused = site.status === 'paused';
      const isBusy = busyId === site.id;
      const firstLink = (site.links || [])[0];
      return `
        <tr>
          ${
            caps.canReorderSites
              ? `
            <td style="width: 96px;">
              <div class="order-controls">
                <button type="button" class="btn btn-icon-sm" data-action="move-up" data-id="${escapeHtml(site.id)}" title="${canReorder ? '上移' : '清空搜索与筛选后可调整顺序'}" aria-label="上移 ${escapeHtml(site.name)}" ${!canReorder || idx === 0 || isBusy ? 'disabled' : ''}>${iconSvg(ArrowUp, 13, 2)}</button>
                <span class="order-num">${idx + 1}</span>
                <button type="button" class="btn btn-icon-sm" data-action="move-down" data-id="${escapeHtml(site.id)}" title="${canReorder ? '下移' : '清空搜索与筛选后可调整顺序'}" aria-label="下移 ${escapeHtml(site.name)}" ${!canReorder || idx === sites.length - 1 || isBusy ? 'disabled' : ''}>${iconSvg(ArrowDown, 13, 2)}</button>
              </div>
            </td>
          `
              : ''
          }
          <td style="min-width: 210px;">
            <div class="table-site-name"><span>${escapeHtml(site.name)}</span>${renderSiteBadges(site)}</div>
            ${site.subtitle ? `<div class="table-site-note${isPaused ? ' is-warning' : ''}">${escapeHtml(site.subtitle)}</div>` : ''}
            <div class="admin-site-id">${escapeHtml(site.id)}${(site.models || []).length ? ` · ${site.models.length} 个模型` : ''}</div>
            ${(site.tags || []).length ? `<div class="tag-list-inline" style="margin-top: 5px;">${site.tags.slice(0, 4).map((t) => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('')}${site.tags.length > 4 ? `<span class="tag-pill tag-pill-more">+${site.tags.length - 4}</span>` : ''}</div>` : ''}
          </td>
          <td style="min-width: 170px;">
            <div class="${site.hasCheckin ? 'spec-value is-strong' : 'spec-value is-muted'}">${escapeHtml(site.checkinHighlight)}</div>
            <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(site.dailyCheckin)}</div>
          </td>
          <td style="width: 110px;">${escapeHtml(site.concurrency)}</td>
          <td style="width: 110px;">
            <div class="admin-link-summary">
              <span>${(site.links || []).length} 条</span>
              ${firstLink ? `<a href="${escapeHtml(firstLink.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(firstLink.url)}">${iconSvg(ExternalLink, 13, 2)}</a>` : ''}
            </div>
          </td>
          <td style="width: ${caps.canDeleteSite ? '186px' : '148px'};">
            <div class="row-actions">
              <button type="button" class="btn" style="height: 30px; padding: 0 9px; font-size: 12px;" data-action="toggle-status" data-id="${escapeHtml(site.id)}" title="${isPaused ? '恢复为可用' : '标记为拉闸中'}" ${isBusy ? 'disabled' : ''}>
                ${iconSvg(Power, 13, 2)}<span>${isPaused ? '恢复可用' : '拉闸'}</span>
              </button>
              <button type="button" class="btn btn-icon-sm" data-action="edit" data-id="${escapeHtml(site.id)}" title="${caps.canEditSiteLinks ? '编辑站点' : '编辑站点信息（邀请链接已锁定）'}" aria-label="编辑 ${escapeHtml(site.name)}" ${isBusy ? 'disabled' : ''}>${iconSvg(Pencil, 14, 2)}</button>
              ${caps.canDeleteSite ? `<button type="button" class="btn btn-icon-sm btn-danger-ghost" data-action="delete" data-id="${escapeHtml(site.id)}" title="删除站点" aria-label="删除 ${escapeHtml(site.name)}" ${isBusy ? 'disabled' : ''}>${iconSvg(Trash2, 14, 2)}</button>` : ''}
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            ${caps.canReorderSites ? '<th>排序</th>' : ''}
            <th>站点</th><th>每日签到</th><th>并发限制</th><th>链接</th><th>操作</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

export function renderSubmissionsList({ submissions, reviewerRole, reviewerUid, loading }) {
  if (loading && submissions.length === 0) {
    return `<div class="empty-state"><div>${iconSvg(Loader2, 24, 2, 'spin')}</div><p>正在加载投稿审核队列...</p></div>`;
  }
  if (submissions.length === 0) {
    return `<div class="empty-state"><div>${iconSvg(CheckCircle2, 26, 1.8)}</div><p>当前筛选下暂无投稿记录</p></div>`;
  }

  const cards = submissions
    .map((sub) => {
      const isPending = sub.reviewStatus === 'pending';
      const subRole = normalizeRole(sub.submittedByRole);
      const isElevated = subRole !== 'user';
      const canReview = canReviewerHandleSubmission(reviewerRole, sub, reviewerUid);
      const requiredLabel = getRequiredReviewerLabel(subRole);

      const statusBadge =
        sub.reviewStatus === 'approved'
          ? `<span class="pill pill-approved">${iconSvg(CheckCircle2, 11, 2.2)}${REVIEW_STATUS_LABELS.approved}</span>`
          : sub.reviewStatus === 'rejected'
            ? `<span class="pill pill-rejected">${iconSvg(XCircle, 11, 2.2)}${REVIEW_STATUS_LABELS.rejected}</span>`
            : `<span class="pill pill-pending">${iconSvg(Clock, 11, 2.2)}${REVIEW_STATUS_LABELS.pending}</span>`;

      const linksHtml = (sub.links || [])
        .map((l) => `<a class="link-url" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" style="display: inline-flex; align-items: center; gap: 4px; margin-right: 12px;">${iconSvg(ExternalLink, 12, 2)}<span>${escapeHtml(l.label)}: ${escapeHtml(l.url)}</span></a>`)
        .join('');

      let footHtml = '';
      if (isPending) {
        if (canReview) {
          footHtml = `
            <div class="submission-foot">
              <span style="font-size: 12px; color: var(--text-muted);">审核要求：${escapeHtml(requiredLabel)} · 通过后立即上架</span>
              <div class="row-actions">
                <button type="button" class="btn btn-danger-ghost" style="height: 30px; font-size: 12px;" data-review-action="reject" data-sub-id="${escapeHtml(sub.submissionId)}">${iconSvg(XCircle, 13, 2)}<span>拒绝</span></button>
                <button type="button" class="btn btn-primary" style="height: 30px; font-size: 12px;" data-review-action="approve" data-sub-id="${escapeHtml(sub.submissionId)}">${iconSvg(CheckCircle2, 13, 2)}<span>通过并上架</span></button>
              </div>
            </div>
          `;
        } else {
          const reason =
            sub.submittedBy === reviewerUid
              ? '不能审核自己提交的公益站，请等待上级审核'
              : `需由 ${requiredLabel} 审核`;
          footHtml = `<div class="submission-foot"><span class="lock-note">${iconSvg(Lock, 12, 2.2)}<span>${escapeHtml(reason)}</span></span></div>`;
        }
      }

      return `
        <article class="submission-card ${isElevated ? 'is-admin-submitted' : ''}">
          <div class="submission-head">
            <div>
              <div class="card-title-row">
                <h3 class="card-title">${escapeHtml(sub.name)}</h3>
                ${statusBadge}
                ${renderRolePill(subRole)}
                ${sub.category === 'image' ? `<span class="pill pill-image">${iconSvg(Sparkles, 11, 2.2)}生图</span>` : ''}
              </div>
              ${sub.subtitle ? `<p class="card-subtitle">${escapeHtml(sub.subtitle)}</p>` : ''}
              <div class="submission-meta">
                <span>ID: <code>${escapeHtml(sub.siteId)}</code></span>
                <span>提交人：${escapeHtml(sub.submittedByEmail || sub.submittedBy || '-')}</span>
                <span>提交于 ${escapeHtml(formatTime(sub.createdAt))}</span>
                ${sub.reviewedAt ? `<span>审核人：${escapeHtml(sub.reviewedByEmail || '-')}（${escapeHtml(formatTime(sub.reviewedAt))}）</span>` : ''}
              </div>
            </div>
            <span class="checkin-tag ${sub.hasCheckin ? 'has-value' : ''}">${escapeHtml(sub.checkinHighlight)}</span>
          </div>
          <div class="submission-body">
            <dl class="spec-list">
              <dt class="spec-label">每日签到</dt><dd class="spec-value">${escapeHtml(sub.dailyCheckin)}</dd>
              <dt class="spec-label">注册送</dt><dd class="spec-value">${escapeHtml(sub.signupBonus)}</dd>
              <dt class="spec-label">邀请奖励</dt><dd class="spec-value">${escapeHtml(sub.inviteReward)}</dd>
              <dt class="spec-label">并发限制</dt><dd class="spec-value">${escapeHtml(sub.concurrency)}</dd>
              ${(sub.tags || []).length ? `<dt class="spec-label">标签</dt><dd class="spec-value"><div class="tag-list-inline">${sub.tags.map((t) => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('')}</div></dd>` : ''}
              ${(sub.models || []).length ? `<dt class="spec-label">支持模型</dt><dd class="spec-value">共 ${sub.models.length} 个：${escapeHtml(sub.models.slice(0, 8).join(', '))}${sub.models.length > 8 ? ` 等 ${sub.models.length} 个` : ''}</dd>` : ''}
              <dt class="spec-label">链接</dt><dd class="spec-value">${linksHtml}</dd>
            </dl>
            ${sub.submitterNote ? `<div class="review-note-box">提交人补充：${escapeHtml(sub.submitterNote)}</div>` : ''}
            ${sub.reviewNote ? `<div class="review-note-box ${sub.reviewStatus === 'rejected' ? 'is-rejected' : ''}">审核意见：${escapeHtml(sub.reviewNote)}</div>` : ''}
          </div>
          ${footHtml}
        </article>
      `;
    })
    .join('');

  return `<div class="submission-list">${cards}</div>`;
}

export function renderAdminUsersSection({ admins, callerRole, currentUserId, loading, error, addEmail, addRole, submitting, busyUserId }) {
  const superCount = admins.filter((a) => a.role === 'super_admin').length;
  const assignable = getAssignableRoles(callerRole);
  const selectedAddRole = assignable.includes(addRole) ? addRole : assignable[0] || 'inspector';

  const legendHtml = ADMIN_ROLES.map(
    (r) => `
      <div class="role-legend-item">
        <div>${renderRolePill(r)}</div>
        <p class="role-legend-desc">${escapeHtml(ROLE_DESCRIPTIONS[r])}</p>
      </div>
    `
  ).join('');

  const rows = admins
    .map((a) => {
      const targetRole = normalizeRole(a.role);
      const isSelf = a.user_id === currentUserId;
      const isLastSuper = targetRole === 'super_admin' && superCount <= 1;
      const canManage = canManageTargetAdmin(callerRole, targetRole);
      const isBusy = busyUserId === a.user_id;

      let controlsHtml = `<span class="lock-note">${iconSvg(Lock, 12, 2.2)}<span>同级或更高级</span></span>`;
      if (canManage) {
        const roleOptions = assignable
          .map((r) => `<option value="${r}" ${r === targetRole ? 'selected' : ''}>${escapeHtml(ROLE_LABELS[r])}</option>`)
          .join('');
        controlsHtml = `
          <div class="row-actions">
            <select
              class="select"
              style="height: 30px; min-height: 30px; width: 142px; padding: 0 8px; font-size: 12px;"
              data-role-select="${escapeHtml(a.user_id)}"
              data-email="${escapeHtml(a.email)}"
              data-current-role="${escapeHtml(targetRole)}"
              aria-label="调整 ${escapeHtml(a.email)} 角色"
              ${isLastSuper || isBusy || !a.email ? 'disabled' : ''}
            >${roleOptions}</select>
            <button
              type="button"
              class="btn btn-icon-sm btn-danger-ghost"
              data-role-action="remove-admin"
              data-user-id="${escapeHtml(a.user_id)}"
              data-email="${escapeHtml(a.email)}"
              title="${isLastSuper ? '系统至少保留一位 L4 超级管理员' : '移除管理员权限'}"
              aria-label="移除 ${escapeHtml(a.email)} 管理员权限"
              ${isLastSuper || isBusy ? 'disabled' : ''}
            >${iconSvg(Trash2, 14, 2)}</button>
          </div>
        `;
      }

      return `
        <tr>
          <td>
            <div class="table-site-name"><span>${escapeHtml(a.email || '(未记录邮箱)')}</span>${isSelf ? '<span class="pill pill-user-role">当前账号</span>' : ''}</div>
            <div class="admin-site-id">${escapeHtml(a.user_id)}</div>
          </td>
          <td>${renderRolePill(targetRole)}</td>
          <td style="font-size: 12px; color: var(--text-muted);">${escapeHtml(formatTime(a.created_at))}</td>
          <td style="width: 220px;">${controlsHtml}</td>
        </tr>
      `;
    })
    .join('');

  return `
    ${error ? `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
    <div class="role-legend-grid">${legendHtml}</div>

    <div style="background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 18px; margin-bottom: 16px;">
      <div style="font-size: 14px; font-weight: 700; margin-bottom: 10px; display: flex; align-items: center; gap: 8px;">
        ${iconSvg(UserPlus, 15, 2)}<span>任命或调整管理员等级</span>
      </div>
      <form id="add-admin-form" class="inline-add-admin">
        <input type="email" id="add-admin-email" class="input" style="max-width: 280px;" required placeholder="已注册用户的邮箱" value="${escapeHtml(addEmail)}" />
        <select id="add-admin-role" class="select" style="width: 170px;" aria-label="角色等级">
          ${assignable.map((r) => `<option value="${r}" ${r === selectedAddRole ? 'selected' : ''}>${escapeHtml(ROLE_LABELS[r])}</option>`).join('')}
        </select>
        <button type="submit" class="btn btn-primary" ${submitting ? 'disabled' : ''}>
          ${submitting ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(Check, 14, 2)}<span>${submitting ? '保存中...' : '保存权限'}</span>
        </button>
      </form>
      <p style="margin: 8px 0 0; font-size: 12px; color: var(--text-muted);">
        对方需先在投稿页注册账号；当前你的身份（${escapeHtml(ROLE_LABELS[callerRole])}）可任命：${escapeHtml(assignable.map((r) => ROLE_LABELS[r]).join('、'))}。
      </p>
    </div>
    ${
      loading && admins.length === 0
        ? `<div class="empty-state"><div>${iconSvg(Loader2, 24, 2, 'spin')}</div><p>加载管理员列表中...</p></div>`
        : `<div class="admin-table-wrap"><table class="admin-table" style="min-width: 680px;"><thead><tr><th>账号</th><th>角色等级</th><th>授权时间</th><th>操作</th></tr></thead><tbody>${rows}</tbody></table></div>`
    }
  `;
}