import { createClient } from '@supabase/supabase-js';
import {
  dbRowToSite,
  deduplicateSiteLinks,
  formatDuplicateMessage,
  planImportBatch,
  dbRowToSubmission,
  getRoleCapabilities,
  normalizeRole,
  normalizeSiteInput,
  siteToDbRow,
  submissionToDbRow,
  validateSiteInput,
} from './model.js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

function requireClient() {
  if (!supabase) {
    throw new Error('未配置 Supabase 环境变量（VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY）');
  }
  return supabase;
}

export async function fetchPublicCatalog() {
  const client = requireClient();
  const [sitesRes, metaRes] = await Promise.all([
    client
      .from('sites')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    client.from('site_meta').select('key, value'),
  ]);

  if (sitesRes.error) {
    throw new Error(`加载站点列表失败：${sitesRes.error.message}`);
  }
  if (metaRes.error) {
    throw new Error(`加载站点元信息失败：${metaRes.error.message}`);
  }

  const metaMap = Object.fromEntries((metaRes.data || []).map((row) => [row.key, row.value]));
  return {
    sites: (sitesRes.data || []).map(dbRowToSite),
    verifiedDate: metaMap.verified_date || null,
    meta: metaMap,
    source: 'supabase',
  };
}

export async function getAuthSessionWithRole() {
  if (!isSupabaseConfigured || !supabase) {
    const caps = getRoleCapabilities('anon');
    return { configured: false, user: null, role: 'anon', caps, isAdmin: false, isSuperAdmin: false, error: null };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    const caps = getRoleCapabilities('anon');
    return { configured: true, user: null, role: 'anon', caps, isAdmin: false, isSuperAdmin: false, error: sessionError.message };
  }

  const user = sessionData?.session?.user ?? null;
  if (!user) {
    const caps = getRoleCapabilities('anon');
    return { configured: true, user: null, role: 'anon', caps, isAdmin: false, isSuperAdmin: false, error: null };
  }

  const { data: adminRow, error: adminError } = await supabase
    .from('admin_users')
    .select('user_id, role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminError) {
    const caps = getRoleCapabilities('user');
    return { configured: true, user, role: 'user', caps, isAdmin: false, isSuperAdmin: false, error: adminError.message };
  }

  const role = adminRow?.role ? normalizeRole(adminRow.role) : 'user';
  const caps = getRoleCapabilities(role);
  return {
    configured: true,
    user,
    role,
    caps,
    isAdmin: caps.canAccessAdmin,
    isSuperAdmin: caps.canDeleteSite,
    error: null,
  };
}

export const getAdminSession = getAuthSessionWithRole;

export async function signInWithEmailPassword(email, password) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  return data;
}

export const signInAdmin = signInWithEmailPassword;

export async function signUpWithEmailPassword(email, password) {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  return {
    user: data.user,
    session: data.session,
    needsEmailConfirm: Boolean(data.user && !data.session),
  };
}

export async function signOutAccount() {
  const client = requireClient();
  const { error } = await client.auth.signOut();
  if (error) throw new Error(error.message);
}

export const signOutAdmin = signOutAccount;

// Direct insert into public.sites (L4 super_admin only via RLS)
export async function createSiteDirect(rawInput, sortOrder) {
  const client = requireClient();
  const normalized = normalizeSiteInput(rawInput);
  const validation = validateSiteInput(normalized);
  if (!validation.ok) throw new Error(validation.errors[0]);

  const row = siteToDbRow(normalized, sortOrder ?? normalized.sortOrder);
  const { data, error } = await client.from('sites').insert(row).select('*').single();
  if (error) throw new Error(`新增站点失败：${error.message}`);
  return dbRowToSite(data);
}

// Update existing site: omit links/sort_order when caller lacks link/order edit permission
export async function updateSiteDirect(rawInput, { allowEditLinks = false, sortOrder } = {}) {
  const client = requireClient();
  const normalized = normalizeSiteInput(rawInput);
  const validation = validateSiteInput(normalized);
  if (!validation.ok) throw new Error(validation.errors[0]);

  const row = siteToDbRow(normalized, sortOrder ?? normalized.sortOrder);
  const { id, links, sort_order, ...safeFields } = row;
  const payload = allowEditLinks ? { ...safeFields, links } : safeFields;

  const { data, error } = await client.from('sites').update(payload).eq('id', id).select('*').single();
  if (error) throw new Error(`更新站点失败：${error.message}`);
  return dbRowToSite(data);
}

export async function updateSiteStatus(id, status) {
  const client = requireClient();
  const { data, error } = await client.from('sites').update({ status }).eq('id', id).select('*').single();
  if (error) throw new Error(`切换状态失败：${error.message}`);
  return dbRowToSite(data);
}

export async function deleteSite(id) {
  const client = requireClient();
  const { error } = await client.from('sites').delete().eq('id', id);
  if (error) throw new Error(`删除站点失败：${error.message}`);
}

export async function reorderSites(orderedIds) {
  const client = requireClient();
  const { error } = await client.rpc('reorder_sites', { ordered_ids: orderedIds });
  if (error) throw new Error(`调整顺序失败：${error.message}`);
}

export async function saveSiteMeta(key, value) {
  const client = requireClient();
  const { data, error } = await client
    .from('site_meta')
    .upsert({ key, value: String(value ?? '').trim() }, { onConflict: 'key' })
    .select('*')
    .single();
  if (error) throw new Error(`保存配置失败：${error.message}`);
  return data;
}

export async function checkSiteDuplicate(rawInput, ignoreSubmissionId = null) {
  const client = requireClient();
  const normalized = normalizeSiteInput(rawInput);
  normalized.links = deduplicateSiteLinks(normalized.links);
  const { data, error } = await client.rpc('check_site_duplicate', {
    p_site_id: normalized.id,
    p_name: normalized.name,
    p_links: normalized.links,
    p_ignore_submission_id: ignoreSubmissionId,
  });
  if (error) throw new Error(`查重失败：${error.message}`);
  return data || { duplicate: false };
}

export async function bulkUpsertSites(rawList, { mode = 'skip' } = {}) {
  const client = requireClient();
  if (!Array.isArray(rawList) || rawList.length === 0) throw new Error('导入列表为空');

  const { sites: existingSites } = await fetchPublicCatalog();
  const plan = planImportBatch(rawList, existingSites, mode);

  if (plan.invalid.length > 0) {
    const first = plan.invalid[0];
    throw new Error(`第 ${first.index} 项（${first.name}）格式错误：${first.error}`);
  }

  if (plan.toWrite.length === 0) {
    return {
      written: [],
      insertedCount: 0,
      updatedCount: 0,
      skipped: plan.skipped,
    };
  }

  let maxOrder = existingSites.reduce((max, s) => Math.max(max, s.sortOrder || 0), 0);
  const rows = plan.toWrite.map((entry) => {
    const sortOrder = entry.existingSortOrder ?? (maxOrder += 10);
    return siteToDbRow(entry.site, sortOrder);
  });

  const { data, error } = await client
    .from('sites')
    .upsert(rows, { onConflict: 'id' })
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) throw new Error(`批量写入失败：${error.message}`);
  return {
    written: (data || []).map(dbRowToSite),
    insertedCount: plan.insertedCount,
    updatedCount: plan.updatedCount,
    skipped: plan.skipped,
  };
}

export async function submitSiteSubmission(rawInput, submitterNote = '') {
  const client = requireClient();
  const normalized = normalizeSiteInput(rawInput);
  normalized.links = deduplicateSiteLinks(normalized.links);
  const validation = validateSiteInput(normalized);
  if (!validation.ok) throw new Error(validation.errors[0]);

  const dup = await checkSiteDuplicate(normalized);
  if (dup?.duplicate) {
    throw new Error(formatDuplicateMessage(dup));
  }

  const row = submissionToDbRow(normalized, submitterNote);
  const { data, error } = await client.from('site_submissions').insert(row).select('*').single();
  if (error) throw new Error(error.message.includes('重复投稿') ? error.message : `提交投稿失败：${error.message}`);
  return dbRowToSubmission(data);
}

export async function fetchMySubmissions(userId) {
  const client = requireClient();
  const { data, error } = await client
    .from('site_submissions')
    .select('*')
    .eq('submitted_by', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`加载我的投稿失败：${error.message}`);
  return (data || []).map(dbRowToSubmission);
}

export async function withdrawSubmission(submissionId) {
  const client = requireClient();
  const { error } = await client.from('site_submissions').delete().eq('id', submissionId);
  if (error) throw new Error(`撤回投稿失败：${error.message}`);
}

export async function fetchAllSubmissions() {
  const client = requireClient();
  const { data, error } = await client
    .from('site_submissions')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(`加载投稿审核队列失败：${error.message}`);
  return (data || []).map(dbRowToSubmission);
}

export async function reviewSubmission({ submissionId, decision, reviewNote = '', siteIdOverride = null }) {
  const client = requireClient();
  const { data, error } = await client.rpc('review_submission', {
    p_submission_id: submissionId,
    p_decision: decision,
    p_review_note: reviewNote,
    p_site_id_override: siteIdOverride || null,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchAdminUsers() {
  const client = requireClient();
  const { data, error } = await client.rpc('list_admin_users');
  if (error) throw new Error(`加载管理员列表失败：${error.message}`);
  return (data || []).map((row) => ({ ...row, role: normalizeRole(row.role) }));
}

export async function setAdminRoleByEmail(email, role) {
  const client = requireClient();
  const { data, error } = await client.rpc('set_admin_role_by_email', {
    target_email: email,
    target_role: role,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function removeAdminUser(userId) {
  const client = requireClient();
  const { error } = await client.rpc('remove_admin_user', {
    target_user_id: userId,
  });
  if (error) throw new Error(error.message);
}

const VISITOR_STORAGE_KEY = 'gongyizhan_visitor_id_v1';

function getOrCreateVisitorId() {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{16,128}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
  }
}

export async function recordDailyVisit() {
  const client = requireClient();
  const visitorHash = getOrCreateVisitorId();
  const { data, error } = await client.rpc('record_daily_visit', {
    p_visitor_hash: visitorHash,
  });
  if (error) throw new Error(error.message);
  return {
    date: data?.date || null,
    todayVisitors: Number(data?.today_visitors ?? 0),
  };
}

export async function fetchDailyVisitStats() {
  const client = requireClient();
  const { data, error } = await client.rpc('get_daily_visit_stats');
  if (error) throw new Error(error.message);
  return {
    date: data?.date || null,
    todayVisitors: Number(data?.today_visitors ?? 0),
  };
}
