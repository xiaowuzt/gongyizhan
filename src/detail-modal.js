import {
  X,
  Copy,
  Check,
  ExternalLink,
  Send,
  Link2,
  Tag,
  Cpu,
} from 'lucide';

export function renderDetailModal({
  mount,
  site,
  selectedTag,
  detailModelQuery,
  copiedKey,
  iconSvg,
  escapeHtml,
  renderBadges,
  onClose,
  onModelQueryChange,
  onCopyText,
  onPickTag,
}) {
  if (!mount) return;
  if (!site) {
    mount.innerHTML = '';
    return;
  }

  const isPaused = site.status === 'paused';
  const tags = site.tags || [];
  const models = site.models || [];
  const links = site.links || [];
  const q = (detailModelQuery || '').trim().toLowerCase();
  const visibleModels = q ? models.filter((m) => m.toLowerCase().includes(q)) : models;

  const buildModelsGrid = (list) => {
    if (models.length === 0) {
      return `<div class="detail-empty-hint">暂未录入支持模型 ID，可在管理后台或投稿时补充。</div>`;
    }
    if (list.length === 0) {
      return `<div class="detail-empty-hint">没有匹配「${escapeHtml(detailModelQuery)}」的模型 ID</div>`;
    }
    return `
      <div class="model-chips-grid">
        ${list
          .map((modelId) => {
            const key = `model-${site.id}-${modelId}`;
            const copied = copiedKey === key;
            return `
              <button
                type="button"
                class="model-chip ${copied ? 'is-copied' : ''}"
                data-copy-model="${escapeHtml(modelId)}"
                data-copy-key="${escapeHtml(key)}"
                title="点击复制模型 ID"
              >
                <span>${escapeHtml(modelId)}</span>
                ${iconSvg(copied ? Check : Copy, 12, 2)}
              </button>
            `;
          })
          .join('')}
      </div>
    `;
  };

  const linksHtml = links
    .map((link, idx) => {
      const copyKey = `detail-${site.id}-${idx}`;
      const isCopied = copiedKey === copyKey;
      const isTg = link.channel === 'telegram';
      return `
        <div class="link-row">
          <div class="link-meta">
            <span class="link-label">${escapeHtml(link.label)}</span>
            <a class="link-url" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.url)}</a>
          </div>
          <div class="link-actions">
            <button
              type="button"
              class="btn btn-icon-sm ${isCopied ? 'is-copied' : ''}"
              data-copy-url="${escapeHtml(link.url)}"
              data-copy-key="${escapeHtml(copyKey)}"
              data-copy-label="${escapeHtml(site.name)}"
              title="复制链接"
              aria-label="复制链接"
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

  mount.innerHTML = `
    <div class="detail-backdrop" id="detail-backdrop">
      <div class="detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-modal-title">
        <div class="detail-head">
          <div class="card-title-wrap">
            <div class="card-title-row">
              <h2 class="card-title" id="detail-modal-title" style="font-size: 18px;">${escapeHtml(site.name)}</h2>
              ${renderBadges(site)}
              <span class="checkin-tag ${site.hasCheckin ? 'has-value' : ''}">${escapeHtml(site.checkinHighlight)}</span>
            </div>
            ${site.subtitle && site.category !== 'image' ? `<p class="card-subtitle${isPaused ? ' is-warning' : ''}">${escapeHtml(site.subtitle)}</p>` : ''}
          </div>
          <button type="button" class="btn btn-icon-sm" id="close-detail-btn" title="关闭" aria-label="关闭">${iconSvg(X, 15, 2)}</button>
        </div>

        <div class="detail-body">
          ${
            tags.length > 0
              ? `
            <section>
              <div class="detail-section-title">
                <span class="detail-section-title-left">${iconSvg(Tag, 14, 2)}<span>标签（${tags.length}）</span></span>
              </div>
              <div class="tag-list-inline">
                ${tags
                  .map(
                    (t) => `<button type="button" class="tag-chip-btn ${selectedTag === t ? 'is-active' : ''}" data-pick-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
                  )
                  .join('')}
              </div>
            </section>
          `
              : ''
          }

          <section>
            <div class="detail-section-title">
              <span class="detail-section-title-left">${iconSvg(Link2, 14, 2)}<span>站点信息</span></span>
            </div>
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
          </section>

          <section>
            <div class="detail-section-title">
              <span class="detail-section-title-left">${iconSvg(Cpu, 14, 2)}<span>支持模型 ID（${models.length}）</span></span>
              ${
                models.length > 0
                  ? `
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  ${
                    models.length > 6
                      ? `<input type="search" id="detail-model-filter" class="model-filter-input" placeholder="筛选模型 ID..." value="${escapeHtml(detailModelQuery)}" aria-label="筛选模型 ID" />`
                      : ''
                  }
                  <button type="button" class="btn" id="copy-all-models-btn" style="height: 28px; padding: 0 9px; font-size: 12px;">
                    ${iconSvg(Copy, 12, 2)}<span>复制全部</span>
                  </button>
                </div>
              `
                  : ''
              }
            </div>
            <div id="detail-models-list">${buildModelsGrid(visibleModels)}</div>
          </section>

          <section>
            <div class="detail-section-title">
              <span class="detail-section-title-left">${iconSvg(ExternalLink, 14, 2)}<span>邀请与注册入口</span></span>
            </div>
            <div class="detail-links-box">${linksHtml}</div>
          </section>
        </div>
      </div>
    </div>
  `;

  const backdrop = document.getElementById('detail-backdrop');
  if (!backdrop) return;

  document.getElementById('close-detail-btn')?.addEventListener('click', onClose);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) return onClose();
    const modelBtn = e.target.closest('[data-copy-model]');
    if (modelBtn) {
      onCopyText(modelBtn.dataset.copyModel, modelBtn.dataset.copyKey, `已复制模型 ID：${modelBtn.dataset.copyModel}`);
      return;
    }
    const copyUrlBtn = e.target.closest('[data-copy-url]');
    if (copyUrlBtn) {
      onCopyText(copyUrlBtn.dataset.copyUrl, copyUrlBtn.dataset.copyKey, `已复制 ${copyUrlBtn.dataset.copyLabel} 邀请链接`);
      return;
    }
    const tagBtn = e.target.closest('[data-pick-tag]');
    if (tagBtn) {
      onPickTag(tagBtn.dataset.pickTag);
    }
  });

  document.getElementById('copy-all-models-btn')?.addEventListener('click', () => {
    if (models.length === 0) return;
    onCopyText(models.join('\n'), `models-all-${site.id}`, `已复制 ${models.length} 个模型 ID`);
  });

  document.getElementById('detail-model-filter')?.addEventListener('input', (e) => {
    const nextQ = e.target.value;
    onModelQueryChange(nextQ);
    const listMount = document.getElementById('detail-models-list');
    if (!listMount) return;
    const lowered = nextQ.trim().toLowerCase();
    const filtered = lowered ? models.filter((m) => m.toLowerCase().includes(lowered)) : models;
    listMount.innerHTML = buildModelsGrid(filtered);
  });
}