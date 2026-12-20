import {
  createElement,
  ShieldCheck,
  LogOut,
  ArrowLeft,
  Plus,
  RefreshCw,
  Download,
  Upload,
  ArrowUp,
  ArrowDown,
  Pencil,
  Trash2,
  Power,
  ExternalLink,
  Copy,
  Check,
  X,
  Database,
  AlertTriangle,
  Search,
  Send,
  Sparkles,
  Loader2,
  Save,
} from 'lucide';

export function iconSvg(iconDef, size = 15, strokeWidth = 2, className = '') {
  const attrs = {
    width: size,
    height: size,
    'stroke-width': strokeWidth,
    'aria-hidden': 'true',
  };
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
          <a class="btn" href="./">
            ${iconSvg(ArrowLeft, 14, 2)}
            <span>返回前台</span>
          </a>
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
            <div>请在本地 <code>.env.local</code> 或 GitHub 仓库 Variables 中配置 <code>VITE_SUPABASE_URL</code> 与 <code>VITE_SUPABASE_ANON_KEY</code>，并在 Supabase 执行 <code>supabase/schema.sql</code>。</div>
          </div>
          <a class="btn btn-primary" href="./">
            ${iconSvg(ArrowLeft, 14, 2)}
            <span>返回前台首页</span>
          </a>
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
              <p class="auth-sub">使用 Supabase 管理员邮箱与密码登录</p>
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
  const grantSql = `insert into public.admin_users (user_id, email)\nvalues ('${userId}', '${email.replace(/'/g, "''")}')\non conflict (user_id) do nothing;`;

  return `
    <div class="admin-auth-wrap">
      ${renderAuthTopbar('待授权')}
      <main class="admin-auth-main">
        <section class="auth-panel auth-panel-wide">
          <div class="auth-head">
            <span class="brand-mark">${iconSvg(AlertTriangle, 18, 2.2)}</span>
            <div>
              <h2 class="auth-title">当前账号尚未加入管理员白名单</h2>
              <p class="auth-sub">${escapeHtml(email || userId)}</p>
            </div>
          </div>
          ${error ? `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
          <div class="alert alert-info">
            ${iconSvg(Database, 15, 2)}
            <div>为保证安全，仅 <code>public.admin_users</code> 表内的账号有写入权限。请在 Supabase SQL Editor 执行下方语句后点击「重新检测」。</div>
          </div>
          <pre class="code-block" id="grant-sql-text">${escapeHtml(grantSql)}</pre>
          <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <button type="button" class="btn btn-primary" id="copy-grant-sql-btn">
              ${iconSvg(Copy, 14, 2)}
              <span>复制授权 SQL</span>
            </button>
            <button type="button" class="btn" id="recheck-admin-btn">
              ${iconSvg(RefreshCw, 14, 2)}
              <span>重新检测</span>
            </button>
            <button type="button" class="btn btn-danger-ghost" id="signout-btn">
              ${iconSvg(LogOut, 14, 2)}
              <span>退出登录</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  `;
}

function renderSiteBadges(site) {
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

export function renderAdminTable({ sites, totalCount, canReorder, busyId }) {
  if (totalCount === 0) {
    return `
      <div class="empty-state">
        <div>${iconSvg(Database, 26, 1.8)}</div>
        <p>数据库里还没有站点数据</p>
        <div style="display: inline-flex; gap: 10px; flex-wrap: wrap; justify-content: center;">
          <button type="button" class="btn btn-primary" id="seed-builtin-btn">
            ${iconSvg(Upload, 14, 2)}
            <span>导入内置 12 个初始站点</span>
          </button>
          <button type="button" class="btn" id="empty-add-site-btn">
            ${iconSvg(Plus, 14, 2)}
            <span>手动新增站点</span>
          </button>
        </div>
      </div>
    `;
  }

  if (sites.length === 0) {
    return `
      <div class="empty-state">
        <div>${iconSvg(Search, 24, 1.8)}</div>
        <p>当前筛选条件下没有匹配的站点</p>
      </div>
    `;
  }

  const rows = sites
    .map((site, idx) => {
      const isPaused = site.status === 'paused';
      const isBusy = busyId === site.id;
      const firstLink = (site.links || [])[0];
      return `
        <tr>
          <td style="width: 96px;">
            <div class="order-controls">
              <button
                type="button"
                class="btn btn-icon-sm"
                data-action="move-up"
                data-id="${escapeHtml(site.id)}"
                title="${canReorder ? '上移' : '清空搜索与筛选后可调整顺序'}"
                aria-label="上移 ${escapeHtml(site.name)}"
                ${!canReorder || idx === 0 || isBusy ? 'disabled' : ''}
              >${iconSvg(ArrowUp, 13, 2)}</button>
              <span class="order-num">${idx + 1}</span>
              <button
                type="button"
                class="btn btn-icon-sm"
                data-action="move-down"
                data-id="${escapeHtml(site.id)}"
                title="${canReorder ? '下移' : '清空搜索与筛选后可调整顺序'}"
                aria-label="下移 ${escapeHtml(site.name)}"
                ${!canReorder || idx === sites.length - 1 || isBusy ? 'disabled' : ''}
              >${iconSvg(ArrowDown, 13, 2)}</button>
            </div>
          </td>
          <td style="min-width: 210px;">
            <div class="table-site-name">
              <span>${escapeHtml(site.name)}</span>
              ${renderSiteBadges(site)}
            </div>
            ${site.subtitle ? `<div class="table-site-note${isPaused ? ' is-warning' : ''}">${escapeHtml(site.subtitle)}</div>` : ''}
            <div class="admin-site-id">${escapeHtml(site.id)}</div>
          </td>
          <td style="min-width: 170px;">
            <div class="${site.hasCheckin ? 'spec-value is-strong' : 'spec-value is-muted'}">${escapeHtml(site.checkinHighlight)}</div>
            <div style="font-size: 12px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(site.dailyCheckin)}</div>
          </td>
          <td style="width: 110px;">${escapeHtml(site.concurrency)}</td>
          <td style="width: 120px;">
            <div class="admin-link-summary">
              <span>${(site.links || []).length} 条</span>
              ${firstLink ? `<a href="${escapeHtml(firstLink.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(firstLink.url)}">${iconSvg(ExternalLink, 13, 2)}</a>` : ''}
            </div>
          </td>
          <td style="width: 186px;">
            <div class="row-actions">
              <button
                type="button"
                class="btn"
                style="height: 30px; padding: 0 9px; font-size: 12px;"
                data-action="toggle-status"
                data-id="${escapeHtml(site.id)}"
                title="${isPaused ? '恢复为可用' : '标记为拉闸中'}"
                ${isBusy ? 'disabled' : ''}
              >
                ${iconSvg(Power, 13, 2)}
                <span>${isPaused ? '恢复可用' : '拉闸'}</span>
              </button>
              <button
                type="button"
                class="btn btn-icon-sm"
                data-action="edit"
                data-id="${escapeHtml(site.id)}"
                title="编辑站点"
                aria-label="编辑 ${escapeHtml(site.name)}"
                ${isBusy ? 'disabled' : ''}
              >${iconSvg(Pencil, 14, 2)}</button>
              <button
                type="button"
                class="btn btn-icon-sm btn-danger-ghost"
                data-action="delete"
                data-id="${escapeHtml(site.id)}"
                title="删除站点"
                aria-label="删除 ${escapeHtml(site.name)}"
                ${isBusy ? 'disabled' : ''}
              >${iconSvg(Trash2, 14, 2)}</button>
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
            <th>排序</th>
            <th>站点</th>
            <th>每日签到</th>
            <th>并发限制</th>
            <th>链接</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

export function renderSiteModal({ mode, draft, error, saving }) {
  const isEdit = mode === 'edit';
  const links = draft.links?.length ? draft.links : [{ label: '邀请链接', url: '', channel: 'web' }];

  const linksHtml = links
    .map(
      (link, idx) => `
      <div class="link-editor-row" data-link-index="${idx}">
        <input type="text" class="input" data-link-field="label" placeholder="标签（如 邀请链接）" value="${escapeHtml(link.label)}" />
        <input type="url" class="input" data-link-field="url" placeholder="https://..." value="${escapeHtml(link.url)}" />
        <select class="select" data-link-field="channel" aria-label="渠道类型">
          <option value="web" ${link.channel === 'web' ? 'selected' : ''}>网页</option>
          <option value="telegram" ${link.channel === 'telegram' ? 'selected' : ''}>TG</option>
        </select>
        <button
          type="button"
          class="btn btn-icon btn-danger-ghost"
          data-remove-link="${idx}"
          title="删除此链接"
          aria-label="删除此链接"
          ${links.length <= 1 ? 'disabled' : ''}
        >${iconSvg(Trash2, 14, 2)}</button>
      </div>
    `
    )
    .join('');

  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="site-modal-title">
        <div class="modal-head">
          <h2 class="modal-title" id="site-modal-title">${isEdit ? `编辑站点 · ${escapeHtml(draft.name)}` : '新增站点'}</h2>
          <button type="button" class="btn btn-icon-sm" data-close-modal title="关闭" aria-label="关闭">${iconSvg(X, 15, 2)}</button>
        </div>

        <form id="site-editor-form" style="display: flex; flex-direction: column; min-height: 0; flex: 1;">
          <div class="modal-body">
            ${error ? `<div class="alert alert-danger" role="alert">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}

            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label" for="field-name">站点名称 *</label>
                <input class="input" id="field-name" name="name" required placeholder="例如 贾维斯 / OmniAI" value="${escapeHtml(draft.name)}" />
              </div>
              <div class="form-field">
                <label class="form-label" for="field-id">
                  <span>站点 ID *</span>
                  <span class="form-hint">${isEdit ? '主键不可改' : '小写字母/数字/-'}</span>
                </label>
                <input class="input" id="field-id" name="id" required placeholder="例如 jarvis" value="${escapeHtml(draft.id)}" ${isEdit ? 'disabled' : ''} />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-field">
                <span class="form-label">站点状态</span>
                <div class="segmented" role="group" aria-label="站点状态">
                  <button type="button" class="segmented-btn ${draft.status === 'active' ? 'is-active' : ''}" data-set-status="active" style="flex: 1;">可用</button>
                  <button type="button" class="segmented-btn ${draft.status === 'paused' ? 'is-active' : ''}" data-set-status="paused" style="flex: 1;">拉闸中</button>
                </div>
              </div>
              <div class="form-field">
                <span class="form-label">站点分类</span>
                <div class="segmented" role="group" aria-label="站点分类">
                  <button type="button" class="segmented-btn ${draft.category === 'api' ? 'is-active' : ''}" data-set-category="api" style="flex: 1;">API 站</button>
                  <button type="button" class="segmented-btn ${draft.category === 'image' ? 'is-active' : ''}" data-set-category="image" style="flex: 1;">生图</button>
                </div>
              </div>
            </div>

            <div class="form-field">
              <label class="form-label" for="field-subtitle">
                <span>备注说明</span>
                <span class="form-hint">拉闸原因或额度到期提醒，选填</span>
              </label>
              <input class="input" id="field-subtitle" name="subtitle" placeholder="例如 额度24小时到期，需每日登录续期" value="${escapeHtml(draft.subtitle)}" />
            </div>

            <div class="form-grid-2">
              <div class="form-field">
                <span class="form-label">每日签到开关</span>
                <label class="checkbox-row">
                  <input type="checkbox" id="field-has-checkin" name="hasCheckin" ${draft.hasCheckin ? 'checked' : ''} />
                  <span>支持每日签到</span>
                </label>
              </div>
              <div class="form-field">
                <label class="form-label" for="field-checkin-score">
                  <span>签到排序分值</span>
                  <span class="form-hint">用于「每日签到优先」排序</span>
                </label>
                <input class="input" id="field-checkin-score" name="checkinScore" type="number" min="0" step="1" value="${escapeHtml(draft.checkinScore)}" ${!draft.hasCheckin ? 'disabled' : ''} />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label" for="field-checkin-highlight">签到右上角简标</label>
                <input class="input" id="field-checkin-highlight" name="checkinHighlight" placeholder="例如 +$300/天 或 无" value="${escapeHtml(draft.checkinHighlight)}" />
              </div>
              <div class="form-field">
                <label class="form-label" for="field-daily-checkin">每日签到详细说明</label>
                <input class="input" id="field-daily-checkin" name="dailyCheckin" placeholder="例如 基础 $288 + 连签递增" value="${escapeHtml(draft.dailyCheckin)}" />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-field">
                <label class="form-label" for="field-concurrency">并发限制说明</label>
                <input class="input" id="field-concurrency" name="concurrency" placeholder="例如 100 或 未标明" value="${escapeHtml(draft.concurrency)}" />
              </div>
              <div class="form-field">
                <label class="form-label" for="field-concurrency-value">
                  <span>并发数值</span>
                  <span class="form-hint">留空表示未标明并发</span>
                </label>
                <input class="input" id="field-concurrency-value" name="concurrencyValue" type="number" min="0" step="1" placeholder="留空或填数字" value="${draft.concurrencyValue === null || draft.concurrencyValue === undefined ? '' : escapeHtml(draft.concurrencyValue)}" />
              </div>
            </div>

            <div class="form-field">
              <label class="form-label" for="field-signup-bonus">注册送</label>
              <textarea class="textarea" id="field-signup-bonus" name="signupBonus" placeholder="例如 新人 $50">${escapeHtml(draft.signupBonus)}</textarea>
            </div>

            <div class="form-field">
              <label class="form-label" for="field-invite-reward">邀请奖励</label>
              <textarea class="textarea" id="field-invite-reward" name="inviteReward" placeholder="例如 邀请人与好友各 $50">${escapeHtml(draft.inviteReward)}</textarea>
            </div>

            <div class="links-section">
              <div class="links-section-head">
                <span class="form-label">邀请链接 *</span>
                <button type="button" class="btn" id="add-link-row-btn" style="height: 28px; padding: 0 9px; font-size: 12px;">
                  ${iconSvg(Plus, 13, 2)}
                  <span>添加链接</span>
                </button>
              </div>
              <div class="links-editor-list" id="links-editor-list">
                ${linksHtml}
              </div>
            </div>
          </div>

          <div class="modal-foot">
            <button type="button" class="btn" data-close-modal ${saving ? 'disabled' : ''}>取消</button>
            <button type="submit" class="btn btn-primary" ${saving ? 'disabled' : ''}>
              ${saving ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(Save, 14, 2)}
              <span>${saving ? '保存中...' : '保存到数据库'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderDeleteModal({ site, deleting, error }) {
  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel modal-panel-sm" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
        <div class="modal-head">
          <h2 class="modal-title" id="delete-modal-title">确认删除站点</h2>
          <button type="button" class="btn btn-icon-sm" data-close-modal title="关闭" aria-label="关闭">${iconSvg(X, 15, 2)}</button>
        </div>
        <div class="modal-body">
          ${error ? `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
          <p style="margin: 0; font-size: 14px; color: var(--text-primary);">
            确定删除 <strong>${escapeHtml(site.name)}</strong>（<code>${escapeHtml(site.id)}</code>）吗？删除后前台会立刻同步移除。
          </p>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close-modal ${deleting ? 'disabled' : ''}>取消</button>
          <button type="button" class="btn btn-danger" id="confirm-delete-btn" ${deleting ? 'disabled' : ''}>
            ${deleting ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(Trash2, 14, 2)}
            <span>${deleting ? '删除中...' : '确认删除'}</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderImportModal({ jsonText, error, importing }) {
  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="import-modal-title">
        <div class="modal-head">
          <h2 class="modal-title" id="import-modal-title">批量导入 JSON</h2>
          <button type="button" class="btn btn-icon-sm" data-close-modal title="关闭" aria-label="关闭">${iconSvg(X, 15, 2)}</button>
        </div>
        <div class="modal-body">
          ${error ? `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
            <label class="btn" style="height: 30px; font-size: 12px;">
              ${iconSvg(Upload, 13, 2)}
              <span>选择 JSON 文件</span>
              <input type="file" id="import-file-input" accept=".json,application/json" style="display: none;" />
            </label>
            <button type="button" class="btn" id="load-builtin-json-btn" style="height: 30px; font-size: 12px;">
              <span>填入内置 12 站点数据</span>
            </button>
          </div>
          <div class="form-field">
            <label class="form-label" for="import-json-textarea">粘贴站点数组 JSON（按 id 增量更新/插入）</label>
            <textarea class="textarea textarea-mono" id="import-json-textarea" style="min-height: 220px;" placeholder='[{"id": "example", "name": "示例站", ...}]'>${escapeHtml(jsonText)}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close-modal ${importing ? 'disabled' : ''}>取消</button>
          <button type="button" class="btn btn-primary" id="confirm-import-btn" ${importing ? 'disabled' : ''}>
            ${importing ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(Check, 14, 2)}
            <span>${importing ? '写入中...' : '确认写入数据库'}</span>
          </button>
        </div>
      </div>
    </div>
  `;
}