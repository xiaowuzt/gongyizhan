import {
  Plus,
  Trash2,
  X,
  AlertTriangle,
  Loader2,
  Save,
  Send,
  Lock,
  Upload,
  Check,
  CheckCircle2,
  XCircle,
} from 'lucide';
import { getRequiredReviewerLabel } from './model.js';
import { escapeHtml, iconSvg } from './admin-ui.js';

export function renderSiteModal({ mode, draft, error, saving, canEditLinks = true, callerRole = 'super_admin' }) {
  const isEdit = mode === 'edit';
  const isSubmitApproval = mode === 'submit-approval';
  const linksLocked = isEdit && !canEditLinks;
  const links = draft.links?.length ? draft.links : [{ label: '邀请链接', url: '', channel: 'web' }];
  const tags = Array.isArray(draft.tags) ? draft.tags : [];
  const models = Array.isArray(draft.models) ? draft.models : [];

  const tagsChipsHtml = tags
    .map(
      (tag, idx) => `<span class="editable-chip"><span>${escapeHtml(tag)}</span><button type="button" class="editable-chip-remove" data-remove-tag="${idx}" title="移除标签" aria-label="移除标签 ${escapeHtml(tag)}">${iconSvg(X, 11, 2.2)}</button></span>`
    )
    .join('');

  const modelsChipsHtml = models
    .map(
      (m, idx) => `<span class="editable-chip is-mono"><span>${escapeHtml(m)}</span><button type="button" class="editable-chip-remove" data-remove-model="${idx}" title="移除模型 ID" aria-label="移除模型 ${escapeHtml(m)}">${iconSvg(X, 11, 2.2)}</button></span>`
    )
    .join('');

  const requiredReviewer = getRequiredReviewerLabel(callerRole);
  const modalTitle = isEdit
    ? `编辑站点 · ${escapeHtml(draft.name)}`
    : isSubmitApproval
      ? `提交新公益站（需 ${escapeHtml(requiredReviewer)} 审核）`
      : '新增站点（直接上架）';

  const submitLabel = isSubmitApproval ? '提交审核' : '保存到数据库';

  const linksHtml = links
    .map(
      (link, idx) => `
      <div class="link-editor-row" data-link-index="${idx}">
        <input type="text" class="input" data-link-field="label" placeholder="标签（如 邀请链接）" value="${escapeHtml(link.label)}" ${linksLocked ? 'disabled' : ''} />
        <input type="url" class="input" data-link-field="url" placeholder="https://..." value="${escapeHtml(link.url)}" ${linksLocked ? 'disabled' : ''} />
        <select class="select" data-link-field="channel" aria-label="渠道类型" ${linksLocked ? 'disabled' : ''}>
          <option value="web" ${link.channel === 'web' ? 'selected' : ''}>网页</option>
          <option value="telegram" ${link.channel === 'telegram' ? 'selected' : ''}>TG</option>
        </select>
        <button type="button" class="btn btn-icon btn-danger-ghost" data-remove-link="${idx}" title="删除此链接" aria-label="删除此链接" ${linksLocked || links.length <= 1 ? 'disabled' : ''}>${iconSvg(Trash2, 14, 2)}</button>
      </div>
    `
    )
    .join('');

  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="site-modal-title">
        <div class="modal-head">
          <h2 class="modal-title" id="site-modal-title">${modalTitle}</h2>
          <button type="button" class="btn btn-icon-sm" data-close-modal title="关闭" aria-label="关闭">${iconSvg(X, 15, 2)}</button>
        </div>

        <form id="site-editor-form" style="display: flex; flex-direction: column; min-height: 0; flex: 1;">
          <div class="modal-body">
            ${isSubmitApproval ? `<div class="alert alert-info">${iconSvg(Lock, 15, 2)}<span>当前等级新增的公益站会进入「投稿审核」队列，待 ${escapeHtml(requiredReviewer)} 审核通过后才会显示到前台。</span></div>` : ''}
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
              <label class="form-label" for="field-subtitle"><span>备注说明</span><span class="form-hint">拉闸原因或额度到期提醒，选填</span></label>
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
                <label class="form-label" for="field-checkin-score"><span>签到排序分值</span><span class="form-hint">用于「每日签到优先」排序</span></label>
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
                <label class="form-label" for="field-concurrency-value"><span>并发数值</span><span class="form-hint">留空表示未标明并发</span></label>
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

            <div class="form-field">
              <label class="form-label" for="field-tag-input">
                <span>自定义标签（已添加 ${tags.length} 个）</span>
                <span class="form-hint">回车或逗号分隔批量添加，如 高并发、Claude、稳定</span>
              </label>
              <div class="chip-editor-row">
                <input class="input" id="field-tag-input" placeholder="输入标签后按回车或点添加..." value="${escapeHtml(draft.tagInput || '')}" />
                <button type="button" class="btn" id="add-tag-btn" style="height: 36px;">${iconSvg(Plus, 13, 2)}<span>添加</span></button>
              </div>
              ${tags.length > 0 ? `<div class="chip-editor-list">${tagsChipsHtml}</div>` : ''}
            </div>

            <div class="form-field">
              <label class="form-label" for="field-model-input">
                <span>支持模型 ID（已添加 ${models.length} 个，点击卡片详情可见）</span>
                <span class="form-hint">支持粘贴逗号/换行分隔的多个模型 ID</span>
              </label>
              <div class="chip-editor-row">
                <input class="input textarea-mono" id="field-model-input" placeholder="例如 claude-sonnet-4-5, gpt-5, gemini-2.5-pro" value="${escapeHtml(draft.modelInput || '')}" />
                <button type="button" class="btn" id="add-model-btn" style="height: 36px;">${iconSvg(Plus, 13, 2)}<span>添加</span></button>
              </div>
              ${models.length > 0 ? `<div class="chip-editor-list">${modelsChipsHtml}</div>` : ''}
            </div>

            <div class="links-section">
              <div class="links-section-head">
                <span class="form-label">邀请链接 * ${linksLocked ? '<span class="form-hint">（仅 L3 高级管理员及以上可修改）</span>' : ''}</span>
                ${
                  linksLocked
                    ? `<span class="lock-note">${iconSvg(Lock, 12, 2.2)}<span>已锁定</span></span>`
                    : `<button type="button" class="btn" id="add-link-row-btn" style="height: 28px; padding: 0 9px; font-size: 12px;">${iconSvg(Plus, 13, 2)}<span>添加链接</span></button>`
                }
              </div>
              <div class="links-editor-list" id="links-editor-list">${linksHtml}</div>
            </div>

            ${
              isSubmitApproval
                ? `
              <div class="form-field" style="margin-top: 14px;">
                <label class="form-label" for="field-submitter-note">给审核员的补充说明（选填）</label>
                <input class="input" id="field-submitter-note" placeholder="例如 已实测可用，请审核上架" value="${escapeHtml(draft.submitterNote || '')}" />
              </div>
            `
                : ''
            }
          </div>

          <div class="modal-foot">
            <button type="button" class="btn" data-close-modal ${saving ? 'disabled' : ''}>取消</button>
            <button type="submit" class="btn btn-primary" ${saving ? 'disabled' : ''}>
              ${saving ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(isSubmitApproval ? Send : Save, 14, 2)}
              <span>${saving ? '提交中...' : submitLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderReviewModal({ submission, decision, siteIdOverride, reviewNote, error, submitting }) {
  const isApprove = decision === 'approved';
  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel modal-panel-sm" role="dialog" aria-modal="true" aria-labelledby="review-modal-title">
        <div class="modal-head">
          <h2 class="modal-title" id="review-modal-title">${isApprove ? '审核通过并上架' : '拒绝投稿'}</h2>
          <button type="button" class="btn btn-icon-sm" data-close-modal title="关闭" aria-label="关闭">${iconSvg(X, 15, 2)}</button>
        </div>
        <form id="review-decision-form">
          <div class="modal-body">
            ${error ? `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
            <p style="margin: 0 0 12px; font-size: 13px; color: var(--text-secondary);">
              站点：<strong>${escapeHtml(submission.name)}</strong>（提交人：${escapeHtml(submission.submittedByEmail || '-')}）
            </p>
            ${
              isApprove
                ? `
              <div class="form-field">
                <label class="form-label" for="review-site-id">
                  <span>上架站点 ID</span>
                  <span class="form-hint">若与已有 ID 冲突可在此修改</span>
                </label>
                <input class="input" id="review-site-id" required value="${escapeHtml(siteIdOverride)}" />
              </div>
            `
                : ''
            }
            <div class="form-field">
              <label class="form-label" for="review-note-input">${isApprove ? '审核备注（选填）' : '拒绝原因（建议填写）'}</label>
              <textarea class="textarea" id="review-note-input" placeholder="${isApprove ? '例如 信息核验无误，已上架' : '例如 邀请链接已失效 / 与已有站点重复'}">${escapeHtml(reviewNote)}</textarea>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn" data-close-modal ${submitting ? 'disabled' : ''}>取消</button>
            <button type="submit" class="btn ${isApprove ? 'btn-primary' : 'btn-danger'}" ${submitting ? 'disabled' : ''}>
              ${submitting ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(isApprove ? CheckCircle2 : XCircle, 14, 2)}
              <span>${submitting ? '处理中...' : isApprove ? '确认通过并上架' : '确认拒绝'}</span>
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

export function renderImportModal({ jsonText, dedupMode = 'skip', preview = null, error, importing }) {
  let previewHtml = '';
  if (preview) {
    if (preview.parseError) {
      previewHtml = `<div class="import-preview-box" style="color: var(--danger);">${escapeHtml(preview.parseError)}</div>`;
    } else {
      const skippedItems = (preview.skipped || [])
        .slice(0, 6)
        .map((s) => `<li>#${s.index} ${escapeHtml(s.name)}：${escapeHtml(s.reason)}</li>`)
        .join('');
      const moreSkipped =
        (preview.skipped || []).length > 6
          ? `<li>……其余 ${(preview.skipped || []).length - 6} 条重复项已省略</li>`
          : '';
      const invalidItems = (preview.invalid || [])
        .slice(0, 4)
        .map((s) => `<li style="color: var(--danger);">#${s.index} ${escapeHtml(s.name)}：${escapeHtml(s.error)}</li>`)
        .join('');

      previewHtml = `
        <div class="import-preview-box">
          <div class="import-preview-stats">
            <span style="color: var(--accent);">将新增 ${preview.insertedCount} 条</span>
            ${preview.updatedCount > 0 ? `<span style="color: var(--blue);">将更新 ${preview.updatedCount} 条</span>` : ''}
            <span style="color: var(--amber);">自动去重跳过 ${(preview.skipped || []).length} 条</span>
            ${(preview.invalid || []).length > 0 ? `<span style="color: var(--danger);">格式错误 ${(preview.invalid || []).length} 条</span>` : ''}
          </div>
          ${skippedItems || invalidItems ? `<ul class="import-preview-list">${invalidItems}${skippedItems}${moreSkipped}</ul>` : ''}
        </div>
      `;
    }
  }

  return `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="import-modal-title">
        <div class="modal-head">
          <h2 class="modal-title" id="import-modal-title">批量导入 JSON（自动去重）</h2>
          <button type="button" class="btn btn-icon-sm" data-close-modal title="关闭" aria-label="关闭">${iconSvg(X, 15, 2)}</button>
        </div>
        <div class="modal-body">
          ${error ? `<div class="alert alert-danger">${iconSvg(AlertTriangle, 15, 2)}<span>${escapeHtml(error)}</span></div>` : ''}
          <div class="import-mode-row">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <label class="btn" style="height: 30px; font-size: 12px;">
                ${iconSvg(Upload, 13, 2)}<span>选择 JSON 文件</span>
                <input type="file" id="import-file-input" accept=".json,application/json" style="display: none;" />
              </label>
              <button type="button" class="btn" id="load-example-json-btn" style="height: 30px; font-size: 12px;"><span>填入示例 JSON</span></button>
              <button type="button" class="btn" id="copy-example-json-btn" style="height: 30px; font-size: 12px;"><span>复制示例 JSON</span></button>
              <button type="button" class="btn" id="load-builtin-json-btn" style="height: 30px; font-size: 12px;"><span>内置 12 站</span></button>
            </div>
          </div>

          <div class="import-mode-row">
            <span class="form-label" style="margin: 0;">去重策略（按 ID / 站点名称 / 邀请链接域名与频道）</span>
            <div class="segmented" role="group" aria-label="去重策略">
              <button type="button" class="segmented-btn ${dedupMode === 'skip' ? 'is-active' : ''}" data-import-mode="skip" style="height: 28px; font-size: 12px;">跳过重复</button>
              <button type="button" class="segmented-btn ${dedupMode === 'update_by_id' ? 'is-active' : ''}" data-import-mode="update_by_id" style="height: 28px; font-size: 12px;">同 ID 覆盖更新</button>
            </div>
          </div>

          <div class="form-field">
            <label class="form-label" for="import-json-textarea">粘贴站点 JSON（支持数组 <code>[...]</code> 或 <code>{"verifiedDate": "...", "sites": [...]}</code>）</label>
            <textarea class="textarea textarea-mono" id="import-json-textarea" style="min-height: 200px;" placeholder='{"verifiedDate":"2026-12-20","sites":[...]}'>${escapeHtml(jsonText)}</textarea>
          </div>

          <div id="import-preview-mount">${previewHtml}</div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close-modal ${importing ? 'disabled' : ''}>取消</button>
          <button type="button" class="btn btn-primary" id="confirm-import-btn" ${importing ? 'disabled' : ''}>
            ${importing ? iconSvg(Loader2, 14, 2, 'spin') : iconSvg(Check, 14, 2)}
            <span>${importing ? '写入中...' : '去重并写入数据库'}</span>
          </button>
        </div>
      </div>
    </div>
  `;
}
