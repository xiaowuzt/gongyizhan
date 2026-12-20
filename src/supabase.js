import { createClient } from '@supabase/supabase-js';
import { dbRowToSite, normalizeSiteInput, siteToDbRow, validateSiteInput } from './model.js';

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

export async function getAdminSession() {
  if (!isSupabaseConfigured || !supabase) {
    return { configured: false, user: null, isAdmin: false, error: null };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    return { configured: true, user: null, isAdmin: false, error: sessionError.message };
  }

  const user = sessionData?.session?.user ?? null;
  if (!user) {
    return { configured: true, user: null, isAdmin: false, error: null };
  }

  const { data: adminRow, error: adminError } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminError) {
    return { configured: true, user, isAdmin: false, error: adminError.message };
  }

  return {
    configured: true,
    user,
    isAdmin: Boolean(adminRow?.user_id),
    error: null,
  };
}

export async function signInAdmin(email, password) {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function signOutAdmin() {
  const client = requireClient();
  const { error } = await client.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

export async function saveSite(rawInput, sortOrder) {
  const client = requireClient();
  const normalized = normalizeSiteInput(rawInput);
  const validation = validateSiteInput(normalized);
  if (!validation.ok) {
    throw new Error(validation.errors[0]);
  }

  const row = siteToDbRow(normalized, sortOrder ?? normalized.sortOrder);
  const { data, error } = await client
    .from('sites')
    .upsert(row, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(`保存站点失败：${error.message}`);
  }
  return dbRowToSite(data);
}

export async function updateSiteStatus(id, status) {
  const client = requireClient();
  const { data, error } = await client
    .from('sites')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`切换状态失败：${error.message}`);
  }
  return dbRowToSite(data);
}

export async function deleteSite(id) {
  const client = requireClient();
  const { error } = await client.from('sites').delete().eq('id', id);
  if (error) {
    throw new Error(`删除站点失败：${error.message}`);
  }
}

export async function reorderSites(orderedIds) {
  const client = requireClient();
  const { error } = await client.rpc('reorder_sites', { ordered_ids: orderedIds });
  if (error) {
    throw new Error(`调整顺序失败：${error.message}`);
  }
}

export async function saveSiteMeta(key, value) {
  const client = requireClient();
  const { data, error } = await client
    .from('site_meta')
    .upsert({ key, value: String(value ?? '').trim() }, { onConflict: 'key' })
    .select('*')
    .single();

  if (error) {
    throw new Error(`保存配置失败：${error.message}`);
  }
  return data;
}

export async function bulkUpsertSites(rawList) {
  const client = requireClient();
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('导入列表为空');
  }

  const rows = rawList.map((raw, idx) => {
    const normalized = normalizeSiteInput(raw);
    const validation = validateSiteInput(normalized);
    if (!validation.ok) {
      throw new Error(`第 ${idx + 1} 项（${normalized.name || normalized.id || '未命名'}）：${validation.errors[0]}`);
    }
    return siteToDbRow(normalized, (idx + 1) * 10);
  });

  const { data, error } = await client
    .from('sites')
    .upsert(rows, { onConflict: 'id' })
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) {
    throw new Error(`批量写入失败：${error.message}`);
  }
  return (data || []).map(dbRowToSite);
}