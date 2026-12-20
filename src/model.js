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