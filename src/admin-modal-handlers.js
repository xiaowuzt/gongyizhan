import { SITES as BUILTIN_SITES } from './data.js';
import { getRequiredReviewerLabel, IMPORT_EXAMPLE_PAYLOAD, normalizeSiteInput, normalizeStringList, planImportBatch, slugifySiteId, validateSiteInput } from './model.js';
import {
  createSiteDirect,
  updateSiteDirect,
  deleteSite,
  saveSiteMeta,
  bulkUpsertSites,
  submitSiteSubmission,
  reviewSubmission,
} from './supabase.js';

function syncDraftFromForm(state) {
  if (!state.modal || state.modal.type !== 'site') return;
  const form = document.getElementById('site-editor-form');
  if (!form) return;
  const draft = state.modal.draft;
  draft.name = form.querySelector('#field-name')?.value ?? draft.name;
  if (state.modal.mode !== 'edit') draft.id = form.querySelector('#field-id')?.value ?? draft.id;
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
  draft.submitterNote = form.querySelector('#field-submitter-note')?.value ?? draft.submitterNote ?? '';
  draft.tagInput = form.querySelector('#field-tag-input')?.value ?? draft.tagInput ?? '';
  draft.modelInput = form.querySelector('#field-model-input')?.value ?? draft.modelInput ?? '';

  const canEditLinks = state.modal.mode !== 'edit' || Boolean(state.modal.canEditLinks);
  if (canEditLinks) {
    const linkRows = [...form.querySelectorAll('[data-link-index]')];
    draft.links = linkRows.map((row) => ({
      label: row.querySelector('[data-link-field="label"]')?.value ?? '',
      url: row.querySelector('[data-link-field="url"]')?.value ?? '',
      channel: row.querySelector('[data-link-field="channel"]')?.value ?? 'web',
    }));
  }
}

export function bindSiteModalEvents(ctx) {
  const { state, render, renderModalRoot, loadSitesData, loadSubmissionsData, showToast } = ctx;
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
  if (state.modal.mode !== 'edit' && nameInput && idInput) {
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
      syncDraftFromForm(state);
      state.modal.draft.status = btn.dataset.setStatus;
      renderModalRoot();
    });
  });

  form.querySelectorAll('[data-set-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm(state);
      state.modal.draft.category = btn.dataset.setCategory;
      renderModalRoot();
    });
  });

  form.querySelector('#field-has-checkin')?.addEventListener('change', (e) => {
    syncDraftFromForm(state);
    state.modal.draft.hasCheckin = e.target.checked;
    if (!e.target.checked) {
      state.modal.draft.checkinScore = 0;
      if (!state.modal.draft.checkinHighlight) state.modal.draft.checkinHighlight = '无';
      if (!state.modal.draft.dailyCheckin) state.modal.draft.dailyCheckin = '无';
    }
    renderModalRoot();
  });

  const commitTagInput = () => {
    syncDraftFromForm(state);
    const extra = normalizeStringList(state.modal.draft.tagInput || '', { maxLength: 32, maxItems: 30 });
    if (extra.length > 0) {
      state.modal.draft.tags = normalizeStringList([...(state.modal.draft.tags || []), ...extra], { maxLength: 32, maxItems: 30 });
      state.modal.draft.tagInput = '';
    }
  };

  const commitModelInput = () => {
    syncDraftFromForm(state);
    const extra = normalizeStringList(state.modal.draft.modelInput || '', { maxLength: 120, maxItems: 300 });
    if (extra.length > 0) {
      state.modal.draft.models = normalizeStringList([...(state.modal.draft.models || []), ...extra], { maxLength: 120, maxItems: 300 });
      state.modal.draft.modelInput = '';
    }
  };

  form.querySelector('#add-tag-btn')?.addEventListener('click', () => {
    commitTagInput();
    renderModalRoot();
    document.getElementById('field-tag-input')?.focus();
  });

  form.querySelector('#field-tag-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitTagInput();
      renderModalRoot();
      document.getElementById('field-tag-input')?.focus();
    }
  });

  form.querySelectorAll('[data-remove-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm(state);
      const idx = Number(btn.dataset.removeTag);
      state.modal.draft.tags = (state.modal.draft.tags || []).filter((_, i) => i !== idx);
      renderModalRoot();
    });
  });

  form.querySelector('#add-model-btn')?.addEventListener('click', () => {
    commitModelInput();
    renderModalRoot();
    document.getElementById('field-model-input')?.focus();
  });

  form.querySelector('#field-model-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitModelInput();
      renderModalRoot();
      document.getElementById('field-model-input')?.focus();
    }
  });

  form.querySelectorAll('[data-remove-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      syncDraftFromForm(state);
      const idx = Number(btn.dataset.removeModel);
      state.modal.draft.models = (state.modal.draft.models || []).filter((_, i) => i !== idx);
      renderModalRoot();
    });
  });

  form.querySelector('#add-link-row-btn')?.addEventListener('click', () => {
    syncDraftFromForm(state);
    state.modal.draft.links.push({ label: '邀请链接', url: '', channel: 'web' });
    renderModalRoot();
  });

  form.querySelectorAll('[data-remove-link]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      syncDraftFromForm(state);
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
    commitTagInput();
    commitModelInput();
    const normalized = normalizeSiteInput(state.modal.draft);
    const check = validateSiteInput(normalized);
    if (!check.ok) {
      state.modal.error = check.errors[0];
      renderModalRoot();
      return;
    }

    if (state.modal.mode !== 'edit' && state.sites.some((s) => s.id === normalized.id)) {
      state.modal.error = `站点 ID「${normalized.id}」已存在，请换一个 ID。`;
      renderModalRoot();
      return;
    }

    state.modal.error = null;
    state.modal.saving = true;
    renderModalRoot();

    try {
      if (state.modal.mode === 'submit-approval') {
        await submitSiteSubmission(normalized, state.modal.draft.submitterNote);
        state.modal = null;
        if (state.caps.canViewReviews) {
          await loadSubmissionsData(false);
          state.activeTab = 'reviews';
          state.reviewFilter = 'pending';
        }
        render();
        showToast(`已提交「${normalized.name}」，等待 ${getRequiredReviewerLabel(state.role)} 审核`);
      } else if (state.modal.mode === 'edit') {
        await updateSiteDirect(normalized, {
          allowEditLinks: state.caps.canEditSiteLinks,
          sortOrder: state.modal.draft.sortOrder,
        });
        state.modal = null;
        await loadSitesData(false);
        showToast(`已更新站点「${normalized.name}」`);
      } else {
        const nextOrder = state.sites.reduce((max, s) => Math.max(max, s.sortOrder || 0), 0) + 10;
        await createSiteDirect(normalized, nextOrder);
        state.modal = null;
        await loadSitesData(false);
        showToast(`已直接上架站点「${normalized.name}」`);
      }
    } catch (err) {
      state.modal.saving = false;
      state.modal.error = err?.message || '操作失败';
      renderModalRoot();
    }
  });
}

export function bindReviewModalEvents(ctx) {
  const { state, renderModalRoot, loadSubmissionsData, loadSitesData, showToast } = ctx;
  const backdrop = document.getElementById('modal-backdrop');
  const form = document.getElementById('review-decision-form');
  if (!backdrop || !form) return;

  backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.modal?.submitting) return;
      state.modal = null;
      renderModalRoot();
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const isApprove = state.modal.decision === 'approved';
    const siteIdOverride = isApprove
      ? form.querySelector('#review-site-id')?.value?.trim() || state.modal.submission.siteId
      : null;
    const reviewNote = form.querySelector('#review-note-input')?.value?.trim() || '';

    state.modal.siteIdOverride = siteIdOverride ?? state.modal.siteIdOverride;
    state.modal.reviewNote = reviewNote;
    state.modal.error = null;
    state.modal.submitting = true;
    renderModalRoot();

    try {
      await reviewSubmission({
        submissionId: state.modal.submission.submissionId,
        decision: state.modal.decision,
        reviewNote,
        siteIdOverride,
      });
      const siteName = state.modal.submission.name;
      state.modal = null;
      await Promise.all([loadSubmissionsData(false), loadSitesData(false)]);
      showToast(isApprove ? `已通过并上架「${siteName}」` : `已拒绝「${siteName}」`);
    } catch (err) {
      state.modal.submitting = false;
      state.modal.error = err?.message || '审核失败';
      renderModalRoot();
    }
  });
}

export function bindDeleteModalEvents(ctx) {
  const { state, renderModalRoot, loadSitesData, showToast } = ctx;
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

function computeImportPreview(rawText, existingSites, mode) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { parseError: 'JSON 语法有误，请检查引号、逗号或括号。' };
  }
  const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.sites) ? parsed.sites : null;
  if (!list || list.length === 0) {
    return { parseError: '未找到有效的 sites 数组。' };
  }
  return planImportBatch(list, existingSites, mode);
}

export function bindImportModalEvents(ctx) {
  const { state, renderModalRoot, loadSitesData, showToast } = ctx;
  const backdrop = document.getElementById('modal-backdrop');
  const textarea = document.getElementById('import-json-textarea');
  if (!backdrop || !textarea) return;

  const refreshPreviewOnly = () => {
    state.modal.jsonText = textarea.value;
    state.modal.preview = computeImportPreview(textarea.value, state.sites, state.modal.dedupMode || 'skip');
    const mount = document.getElementById('import-preview-mount');
    if (!mount) return;
    const p = state.modal.preview;
    if (!p) {
      mount.innerHTML = '';
      return;
    }
    if (p.parseError) {
      mount.innerHTML = `<div class="import-preview-box" style="color: var(--danger);">${p.parseError}</div>`;
      return;
    }
    const esc = (s) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const skippedItems = (p.skipped || [])
      .slice(0, 6)
      .map((s) => `<li>#${s.index} ${esc(s.name)}：${esc(s.reason)}</li>`)
      .join('');
    const moreSkipped = (p.skipped || []).length > 6 ? `<li>……其余 ${(p.skipped || []).length - 6} 条重复项已省略</li>` : '';
    const invalidItems = (p.invalid || [])
      .slice(0, 4)
      .map((s) => `<li style="color: var(--danger);">#${s.index} ${esc(s.name)}：${esc(s.error)}</li>`)
      .join('');
    mount.innerHTML = `
      <div class="import-preview-box">
        <div class="import-preview-stats">
          <span style="color: var(--accent);">将新增 ${p.insertedCount} 条</span>
          ${p.updatedCount > 0 ? `<span style="color: var(--blue);">将更新 ${p.updatedCount} 条</span>` : ''}
          <span style="color: var(--amber);">自动去重跳过 ${(p.skipped || []).length} 条</span>
          ${(p.invalid || []).length > 0 ? `<span style="color: var(--danger);">格式错误 ${(p.invalid || []).length} 条</span>` : ''}
        </div>
        ${skippedItems || invalidItems ? `<ul class="import-preview-list">${invalidItems}${skippedItems}${moreSkipped}</ul>` : ''}
      </div>
    `;
  };

  backdrop.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.modal?.importing) return;
      state.modal = null;
      renderModalRoot();
    });
  });

  backdrop.querySelectorAll('[data-import-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.modal.jsonText = textarea.value;
      state.modal.dedupMode = btn.dataset.importMode;
      state.modal.preview = computeImportPreview(textarea.value, state.sites, state.modal.dedupMode);
      renderModalRoot();
    });
  });

  textarea.addEventListener('input', refreshPreviewOnly);

  document.getElementById('import-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    textarea.value = text;
    state.modal.error = null;
    refreshPreviewOnly();
  });

  document.getElementById('load-example-json-btn')?.addEventListener('click', () => {
    textarea.value = JSON.stringify(IMPORT_EXAMPLE_PAYLOAD, null, 2);
    state.modal.error = null;
    refreshPreviewOnly();
  });

  document.getElementById('copy-example-json-btn')?.addEventListener('click', async () => {
    const text = JSON.stringify(IMPORT_EXAMPLE_PAYLOAD, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制示例 JSON');
    } catch {
      showToast('复制失败，请点击「填入示例 JSON」手动复制');
    }
  });

  document.getElementById('load-builtin-json-btn')?.addEventListener('click', () => {
    textarea.value = JSON.stringify(BUILTIN_SITES, null, 2);
    state.modal.error = null;
    refreshPreviewOnly();
  });

  document.getElementById('confirm-import-btn')?.addEventListener('click', async () => {
    const rawText = textarea.value.trim();
    const mode = state.modal.dedupMode || 'skip';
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
      state.modal.error = '未找到有效的站点数组。';
      renderModalRoot();
      return;
    }

    const preview = planImportBatch(list, state.sites, mode);
    state.modal.preview = preview;
    if (preview.invalid.length > 0) {
      const first = preview.invalid[0];
      state.modal.error = `第 ${first.index} 项（${first.name}）格式错误：${first.error}`;
      renderModalRoot();
      return;
    }
    if (preview.toWrite.length === 0) {
      state.modal.error = `去重后无新增或需更新站点（已跳过 ${preview.skipped.length} 条重复项）。`;
      renderModalRoot();
      return;
    }

    state.modal.error = null;
    state.modal.importing = true;
    renderModalRoot();
    try {
      const res = await bulkUpsertSites(list, { mode });
      if (parsed && !Array.isArray(parsed) && typeof parsed.verifiedDate === 'string' && parsed.verifiedDate.trim()) {
        await saveSiteMeta('verified_date', parsed.verifiedDate.trim());
      }
      state.modal = null;
      await loadSitesData(false);
      const parts = [];
      if (res.insertedCount > 0) parts.push(`新增 ${res.insertedCount} 条`);
      if (res.updatedCount > 0) parts.push(`更新 ${res.updatedCount} 条`);
      if (res.skipped.length > 0) parts.push(`去重跳过 ${res.skipped.length} 条`);
      showToast(`导入完成：${parts.join('，')}`);
    } catch (err) {
      state.modal.importing = false;
      state.modal.error = err?.message || '批量导入失败';
      renderModalRoot();
    }
  });
}
