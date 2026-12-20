export const VALID_STATUSES = ['active', 'paused'];
export const VALID_CATEGORIES = ['api', 'image'];
export const VALID_CHANNELS = ['web', 'telegram'];

export const ADMIN_ROLES = ['inspector', 'reviewer', 'senior_admin', 'super_admin'];

export const ROLE_LEVELS = {
  anon: 0,
  user: 1,
  inspector: 10,
  reviewer: 20,
  senior_admin: 30,
  super_admin: 100,
};

export const ROLE_LABELS = {
  super_admin: 'L4 超级管理员',
  senior_admin: 'L3 高级管理员',
  reviewer: 'L2 审核员',
  inspector: 'L1 巡检员',
  user: '注册用户',
  anon: '访客',
};

export const ROLE_DESCRIPTIONS = {
  inspector: '可切换拉闸状态、更新签到/备注等文本信息；不可改邀请链接、不可审核或增删站',
  reviewer: '含 L1 权限，可审核用户投稿；提交新站需 L3/L4 审核；不可改邀请链接、不可删站',
  senior_admin: '含 L2 权限，可改邀请链接/排序/核查日期、审核 L1/L2 提交、管理 L1/L2；新站需 L4 审核；不可删站',
  super_admin: '全权限：直接上架、删除站点、批量导入、终审全部投稿、管理全部管理员等级',
};

export const REVIEW_STATUS_LABELS = {
  pending: '待审核',
  approved: '已通过',
  rejected: '已拒绝',
};

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export function normalizeRole(role) {
  if (role === 'admin') return 'reviewer';
  if (Object.prototype.hasOwnProperty.call(ROLE_LEVELS, role)) return role;
  return 'user';
}

export function getRoleLevel(role) {
  return ROLE_LEVELS[normalizeRole(role)] ?? 0;
}

export function getRoleCapabilities(role) {
  const normalized = normalizeRole(role);
  const level = getRoleLevel(normalized);
  return {
    role: normalized,
    level,
    canAccessAdmin: level >= 10,
    canEditSiteInfo: level >= 10,
    canToggleSiteStatus: level >= 10,
    canViewReviews: level >= 20,
    canSubmitNewSite: level >= 20,
    canEditSiteLinks: level >= 30,
    canReorderSites: level >= 30,
    canEditMeta: level >= 30,
    canManageAdmins: level >= 30,
    canDirectCreateSite: level >= 100,
    canDeleteSite: level >= 100,
    canBulkImport: level >= 100,
  };
}

export function getRequiredReviewerLevel(submittedByRole) {
  const r = normalizeRole(submittedByRole);
  if (r === 'user') return 20;
  if (r === 'inspector' || r === 'reviewer') return 30;
  return 100;
}

export function getRequiredReviewerLabel(submittedByRole) {
  const req = getRequiredReviewerLevel(submittedByRole);
  if (req >= 100) return 'L4 超级管理员';
  if (req >= 30) return 'L3 高级管理员 / L4 超级管理员';
  return 'L2 审核员及以上';
}

export function canReviewerHandleSubmission(reviewerRole, submission, reviewerUid = null) {
  if (!submission || submission.reviewStatus !== 'pending') return false;
  const level = getRoleLevel(reviewerRole);
  if (level < 20) return false;
  const required = getRequiredReviewerLevel(submission.submittedByRole);
  if (level < required) return false;
  if (reviewerUid && submission.submittedBy === reviewerUid && level < 100) return false;
  return true;
}

export function getAssignableRoles(callerRole) {
  const level = getRoleLevel(callerRole);
  if (level >= 100) return ['inspector', 'reviewer', 'senior_admin', 'super_admin'];
  if (level >= 30) return ['inspector', 'reviewer'];
  return [];
}

export function canManageTargetAdmin(callerRole, targetRole) {
  const callerLevel = getRoleLevel(callerRole);
  if (callerLevel < 30) return false;
  if (callerLevel >= 100) return true;
  return getRoleLevel(targetRole) < callerLevel;
}

export function isValidHttpUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function slugifySiteId(name) {
  const ascii = String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  if (ascii && ID_PATTERN.test(ascii)) {
    return ascii;
  }
  const suffix = Date.now().toString(36).slice(-6);
  return `site-${suffix}`;
}

export function normalizeLink(raw) {
  const url = String(raw?.url ?? '').trim();
  const inferredChannel = /^https?:\/\/(t\.me|telegram\.me)\//i.test(url) ? 'telegram' : 'web';
  const channel = VALID_CHANNELS.includes(raw?.channel) ? raw.channel : inferredChannel;
  return {
    label: String(raw?.label ?? '').trim() || (channel === 'telegram' ? '邀请链接（TG）' : '邀请链接'),
    url,
    channel,
  };
}

export function normalizeStringList(raw, { maxLength = 120, maxItems = 200 } = {}) {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[\n,，;；]+/)
      : [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const cleaned = String(item ?? '').trim().slice(0, maxLength);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeSiteInput(raw) {
  const hasCheckin = Boolean(raw?.hasCheckin ?? raw?.has_checkin ?? false);
  const rawScore = raw?.checkinScore ?? raw?.checkin_score ?? 0;
  const parsedScore = rawScore === '' || rawScore === null || rawScore === undefined ? 0 : Number(rawScore);

  const rawConcVal = raw?.concurrencyValue ?? raw?.concurrency_value;
  const parsedConcVal =
    rawConcVal === '' || rawConcVal === null || rawConcVal === undefined ? null : Number(rawConcVal);

  const linksSource = Array.isArray(raw?.links) ? raw.links : [];
  const links = linksSource
    .map(normalizeLink)
    .filter((l) => l.url !== '' || l.label !== '');

  const status = VALID_STATUSES.includes(raw?.status) ? raw.status : 'active';
  const category = VALID_CATEGORIES.includes(raw?.category) ? raw.category : 'api';

  return {
    id: String(raw?.id ?? raw?.siteId ?? raw?.site_id ?? '').trim().toLowerCase(),
    name: String(raw?.name ?? '').trim(),
    subtitle: String(raw?.subtitle ?? '').trim(),
    status,
    category,
    hasCheckin,
    checkinScore: hasCheckin ? (Number.isFinite(parsedScore) ? Math.trunc(parsedScore) : NaN) : 0,
    checkinHighlight: String(raw?.checkinHighlight ?? raw?.checkin_highlight ?? '').trim() || (hasCheckin ? '有签到' : '无'),
    concurrencyValue: parsedConcVal === null ? null : (Number.isFinite(parsedConcVal) ? Math.trunc(parsedConcVal) : NaN),
    signupBonus: String(raw?.signupBonus ?? raw?.signup_bonus ?? '').trim() || '未标明',
    dailyCheckin: String(raw?.dailyCheckin ?? raw?.daily_checkin ?? '').trim() || (hasCheckin ? '每日可签到' : '无'),
    inviteReward: String(raw?.inviteReward ?? raw?.invite_reward ?? '').trim() || '未标明',
    concurrency:
      String(raw?.concurrency ?? '').trim() ||
      (parsedConcVal !== null && Number.isFinite(parsedConcVal) ? String(Math.trunc(parsedConcVal)) : '未标明'),
    links,
    models: normalizeStringList(raw?.models ?? raw?.modelIds ?? raw?.model_ids ?? [], { maxLength: 120, maxItems: 300 }),
    tags: normalizeStringList(raw?.tags ?? [], { maxLength: 32, maxItems: 30 }),
    sortOrder: Number.isFinite(Number(raw?.sortOrder ?? raw?.sort_order))
      ? Math.trunc(Number(raw?.sortOrder ?? raw?.sort_order))
      : 100,
  };
}

export function validateSiteInput(site) {
  const errors = [];

  if (!site.id || !ID_PATTERN.test(site.id)) {
    errors.push('站点 ID 仅支持小写字母、数字、连字符或下划线，且须以字母或数字开头。');
  }
  if (!site.name) {
    errors.push('站点名称不能为空。');
  }
  if (!VALID_STATUSES.includes(site.status)) {
    errors.push('状态值无效。');
  }
  if (!VALID_CATEGORIES.includes(site.category)) {
    errors.push('分类值无效。');
  }
  if (!Number.isInteger(site.checkinScore) || site.checkinScore < 0) {
    errors.push('签到排序分值须为不小于 0 的整数。');
  }
  if (site.concurrencyValue !== null && (!Number.isInteger(site.concurrencyValue) || site.concurrencyValue < 0)) {
    errors.push('并发数值留空或填写不小于 0 的整数。');
  }
  if (!Array.isArray(site.links) || site.links.length === 0) {
    errors.push('至少需要保留一条邀请链接。');
  } else {
    site.links.forEach((link, idx) => {
      if (!link.label) {
        errors.push(`第 ${idx + 1} 条链接的标签不能为空。`);
      }
      if (!isValidHttpUrl(link.url)) {
        errors.push(`第 ${idx + 1} 条链接的 URL 须以 http:// 或 https:// 开头。`);
      }
    });
  }

  return { ok: errors.length === 0, errors };
}

export function dbRowToSite(row) {
  return {
    id: row.id,
    name: row.name,
    subtitle: row.subtitle ?? '',
    status: row.status ?? 'active',
    category: row.category ?? 'api',
    hasCheckin: Boolean(row.has_checkin),
    checkinScore: Number(row.checkin_score) || 0,
    checkinHighlight: row.checkin_highlight ?? '无',
    concurrencyValue: row.concurrency_value === null || row.concurrency_value === undefined ? null : Number(row.concurrency_value),
    signupBonus: row.signup_bonus ?? '未标明',
    dailyCheckin: row.daily_checkin ?? '无',
    inviteReward: row.invite_reward ?? '未标明',
    concurrency: row.concurrency ?? '未标明',
    links: Array.isArray(row.links) ? row.links.map(normalizeLink) : [],
    models: normalizeStringList(row.models, { maxLength: 120, maxItems: 300 }),
    tags: normalizeStringList(row.tags, { maxLength: 32, maxItems: 30 }),
    sortOrder: Number(row.sort_order) || 100,
    updatedAt: row.updated_at ?? null,
  };
}

export function siteToDbRow(site, sortOrder) {
  return {
    id: site.id,
    name: site.name,
    subtitle: site.subtitle,
    status: site.status,
    category: site.category,
    has_checkin: site.hasCheckin,
    checkin_score: site.checkinScore,
    checkin_highlight: site.checkinHighlight,
    concurrency_value: site.concurrencyValue,
    signup_bonus: site.signupBonus,
    daily_checkin: site.dailyCheckin,
    invite_reward: site.inviteReward,
    concurrency: site.concurrency,
    links: site.links,
    models: site.models || [],
    tags: site.tags || [],
    sort_order: sortOrder ?? site.sortOrder ?? 100,
  };
}

export function submissionToDbRow(site, submitterNote = '') {
  return {
    site_id: site.id,
    name: site.name,
    subtitle: site.subtitle,
    status: site.status,
    category: site.category,
    has_checkin: site.hasCheckin,
    checkin_score: site.checkinScore,
    checkin_highlight: site.checkinHighlight,
    concurrency_value: site.concurrencyValue,
    signup_bonus: site.signupBonus,
    daily_checkin: site.dailyCheckin,
    invite_reward: site.inviteReward,
    concurrency: site.concurrency,
    links: site.links,
    models: site.models || [],
    tags: site.tags || [],
    submitter_note: String(submitterNote ?? '').trim(),
  };
}

export function dbRowToSubmission(row) {
  return {
    submissionId: row.id,
    siteId: row.site_id,
    name: row.name,
    subtitle: row.subtitle ?? '',
    status: row.status ?? 'active',
    category: row.category ?? 'api',
    hasCheckin: Boolean(row.has_checkin),
    checkinScore: Number(row.checkin_score) || 0,
    checkinHighlight: row.checkin_highlight ?? '无',
    concurrencyValue: row.concurrency_value === null || row.concurrency_value === undefined ? null : Number(row.concurrency_value),
    signupBonus: row.signup_bonus ?? '未标明',
    dailyCheckin: row.daily_checkin ?? '无',
    inviteReward: row.invite_reward ?? '未标明',
    concurrency: row.concurrency ?? '未标明',
    links: Array.isArray(row.links) ? row.links.map(normalizeLink) : [],
    models: normalizeStringList(row.models, { maxLength: 120, maxItems: 300 }),
    tags: normalizeStringList(row.tags, { maxLength: 32, maxItems: 30 }),
    submitterNote: row.submitter_note ?? '',
    submittedBy: row.submitted_by ?? null,
    submittedByEmail: row.submitted_by_email ?? '',
    submittedByRole: normalizeRole(row.submitted_by_role ?? 'user'),
    reviewStatus: row.review_status ?? 'pending',
    reviewNote: row.review_note ?? '',
    reviewedBy: row.reviewed_by ?? null,
    reviewedByEmail: row.reviewed_by_email ?? '',
    reviewedAt: row.reviewed_at ?? null,
    createdAt: row.created_at ?? null,
  };
}
export const IMPORT_EXAMPLE_PAYLOAD = {
  verifiedDate: '2026-12-20',
  sites: [
    {
      id: 'demo-api',
      name: '示例公益站 API',
      subtitle: '额度每日 00:00 重置（选填）',
      status: 'active',
      category: 'api',
      hasCheckin: true,
      checkinScore: 100,
      checkinHighlight: '+$100/天',
      concurrencyValue: 10,
      signupBonus: '新人注册送 $50',
      dailyCheckin: '每日登录签到 +$100/天',
      inviteReward: '邀请人与好友各得 $50',
      concurrency: '10',
      tags: ['高并发', '每日签到', 'Claude', 'GPT'],
      models: ['claude-sonnet-4-5', 'gpt-5', 'gemini-2.5-pro', 'deepseek-r1'],
      links: [
        {
          label: '邀请链接',
          url: 'https://api.example.com/register?aff=DEMO123',
          channel: 'web',
        },
        {
          label: 'TG 群领码',
          url: 'https://t.me/example_gongyizhan',
          channel: 'telegram',
        },
      ],
    },
    {
      id: 'demo-image',
      name: '示例生图公益站',
      subtitle: '生图',
      status: 'active',
      category: 'image',
      hasCheckin: true,
      checkinScore: 20,
      checkinHighlight: '+20 Credit/天',
      concurrencyValue: null,
      signupBonus: '20 Credit',
      dailyCheckin: '+20 Credit/天',
      inviteReward: '双方各得 20 Credit',
      concurrency: '未标明',
      tags: ['生图', '每日签到'],
      models: ['gpt-image-1', 'flux-pro'],
      links: [
        {
          label: '邀请链接',
          url: 'https://draw.example.org/sign-up?invite=DRAW99',
          channel: 'web',
        },
      ],
    },
  ],
};

const SHARED_PATH_HOSTS = new Set([
  't.me',
  'telegram.me',
  'discord.gg',
  'discord.com',
  'github.com',
  'linux.do',
  'qm.qq.com',
  'jq.qq.com',
]);

export function normalizeSiteName(name) {
  return String(name ?? '')
    .trim()
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function extractLinkKey(rawUrl) {
  const cleaned = String(rawUrl ?? '').trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!host) return '';
    if (SHARED_PATH_HOSTS.has(host)) {
      const path = parsed.pathname.replace(/\/+$/, '');
      if (!path) return host;
      if ((host === 't.me' || host === 'telegram.me') && path.startsWith('/+')) {
        return `${host}${path}`;
      }
      return `${host}${path.toLowerCase()}`;
    }
    return host;
  } catch {
    return '';
  }
}

export function extractLinkKeys(links) {
  if (!Array.isArray(links)) return [];
  const seen = new Set();
  for (const link of links) {
    const k = extractLinkKey(link?.url);
    if (k) seen.add(k);
  }
  return [...seen];
}

export function deduplicateSiteLinks(links) {
  if (!Array.isArray(links)) return [];
  const seenUrls = new Set();
  const result = [];
  for (const raw of links) {
    const link = normalizeLink(raw);
    if (!link.url) continue;
    const urlKey = link.url.trim().toLowerCase().replace(/\/+$/, '');
    if (seenUrls.has(urlKey)) continue;
    seenUrls.add(urlKey);
    result.push(link);
  }
  return result;
}

export function formatDuplicateMessage(dup) {
  if (!dup || !dup.duplicate) return '';
  const sourceLabel = dup.source === 'pending_submission' ? '待审核投稿' : '已收录站点';
  const matchedName = dup.matched_name || dup.matchedName || '';
  const matchedKey = dup.matched_key || dup.matchedKey || '';
  if (dup.reason === 'id') {
    return `重复条目：与${sourceLabel}「${matchedName}」的站点 ID（${matchedKey}）冲突`;
  }
  if (dup.reason === 'name') {
    return `重复条目：与${sourceLabel}「${matchedName}」同名`;
  }
  return `重复条目：与${sourceLabel}「${matchedName}」的链接地址（${matchedKey}）重复`;
}

/**
 * Plan a deduplicated batch import against existing DB sites.
 * mode: 'skip' (skip any duplicate by id / name / link) | 'update_by_id' (update matched id, still dedup batch & cross-id name/link)
 */
export function planImportBatch(rawList, existingSites = [], mode = 'skip') {
  const existingById = new Map();
  const existingByName = new Map();
  const existingByLink = new Map();

  for (const s of existingSites) {
    const id = String(s.id || '').trim().toLowerCase();
    const nameKey = normalizeSiteName(s.name);
    if (id) existingById.set(id, s);
    if (nameKey && !existingByName.has(nameKey)) existingByName.set(nameKey, s);
    for (const k of extractLinkKeys(s.links)) {
      if (!existingByLink.has(k)) existingByLink.set(k, s);
    }
  }

  const seenBatchIds = new Set();
  const seenBatchNames = new Map();
  const seenBatchLinks = new Map();

  const toWrite = [];
  const skipped = [];
  const invalid = [];

  rawList.forEach((raw, idx) => {
    const normalized = normalizeSiteInput(raw);
    normalized.links = deduplicateSiteLinks(normalized.links);
    const check = validateSiteInput(normalized);
    if (!check.ok) {
      invalid.push({ index: idx + 1, name: normalized.name || normalized.id || `第 ${idx + 1} 项`, error: check.errors[0] });
      return;
    }

    const nameKey = normalizeSiteName(normalized.name);
    const linkKeys = extractLinkKeys(normalized.links);

    // 1. Batch-internal deduplication
    if (seenBatchIds.has(normalized.id)) {
      skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `导入列表内重复（同 ID：${normalized.id}）` });
      return;
    }
    if (nameKey && seenBatchNames.has(nameKey)) {
      skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `导入列表内重复（与「${seenBatchNames.get(nameKey)}」同名）` });
      return;
    }
    const batchDupLink = linkKeys.find((k) => seenBatchLinks.has(k));
    if (batchDupLink) {
      skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `导入列表内重复（与「${seenBatchLinks.get(batchDupLink)}」同域名/频道：${batchDupLink}）` });
      return;
    }

    // 2. Existing-database deduplication
    const matchedIdSite = existingById.get(normalized.id);
    const matchedNameSite = nameKey ? existingByName.get(nameKey) : null;
    const matchedLinkEntry = linkKeys
      .map((k) => ({ key: k, site: existingByLink.get(k) }))
      .find((entry) => Boolean(entry.site));

    if (mode === 'skip') {
      if (matchedIdSite) {
        skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `库内已存在（同 ID，已收录站点「${matchedIdSite.name}」）` });
        return;
      }
      if (matchedNameSite) {
        skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `库内已存在（与「${matchedNameSite.name}」同名）` });
        return;
      }
      if (matchedLinkEntry) {
        skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `库内已存在（与「${matchedLinkEntry.site.name}」同链接：${matchedLinkEntry.key}）` });
        return;
      }
    } else if (mode === 'update_by_id') {
      if (matchedNameSite && matchedNameSite.id !== normalized.id) {
        skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `与库内其他站点「${matchedNameSite.name}」(${matchedNameSite.id}) 同名冲突` });
        return;
      }
      if (matchedLinkEntry && matchedLinkEntry.site.id !== normalized.id) {
        skipped.push({ index: idx + 1, name: normalized.name, id: normalized.id, reason: `与库内其他站点「${matchedLinkEntry.site.name}」(${matchedLinkEntry.site.id}) 同链接冲突：${matchedLinkEntry.key}` });
        return;
      }
    }

    seenBatchIds.add(normalized.id);
    if (nameKey) seenBatchNames.set(nameKey, normalized.name);
    for (const k of linkKeys) seenBatchLinks.set(k, normalized.name);

    toWrite.push({
      site: normalized,
      action: matchedIdSite ? 'update' : 'insert',
      existingSortOrder: matchedIdSite ? matchedIdSite.sortOrder : null,
    });
  });

  return {
    toWrite,
    insertedCount: toWrite.filter((x) => x.action === 'insert').length,
    updatedCount: toWrite.filter((x) => x.action === 'update').length,
    skipped,
    invalid,
  };
}