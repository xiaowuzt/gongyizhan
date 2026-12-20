import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITES, VERIFIED_DATE } from '../src/data.js';
import {
  canManageTargetAdmin,
  canReviewerHandleSubmission,
  dbRowToSite,
  dbRowToSubmission,
  getAssignableRoles,
  getRoleCapabilities,
  IMPORT_EXAMPLE_PAYLOAD,
  deduplicateSiteLinks,
  extractLinkKey,
  isValidHttpUrl,
  planImportBatch,
  normalizeSiteInput,
  normalizeStringList,
  siteToDbRow,
  slugifySiteId,
  submissionToDbRow,
  validateSiteInput,
} from '../src/model.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('all built-in sites pass normalization, validation, and DB roundtrip', () => {
  assert.equal(SITES.length, 12);
  SITES.forEach((site, idx) => {
    const normalized = normalizeSiteInput(site);
    const result = validateSiteInput(normalized);
    assert.equal(result.ok, true, `Site ${site.id} failed validation: ${result.errors.join('; ')}`);
    const restored = dbRowToSite(siteToDbRow(normalized, (idx + 1) * 10));
    assert.equal(restored.id, site.id);
    assert.deepEqual(restored.links, site.links);
  });
});

test('validateSiteInput rejects bad IDs, bad URLs, negative numbers, and empty links', () => {
  assert.equal(isValidHttpUrl('https://example.com/register'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  const bad = normalizeSiteInput({
    id: 'BAD ID!',
    name: '',
    status: 'active',
    category: 'api',
    hasCheckin: true,
    checkinScore: -10,
    concurrencyValue: -2,
    links: [{ label: '邀请', url: 'javascript:alert(1)', channel: 'web' }],
  });
  const res = validateSiteInput(bad);
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 4);
});

test('slugifySiteId produces valid IDs for ASCII and Chinese names', () => {
  assert.equal(slugifySiteId('12ZX API公益站'), '12zx-api');
  assert.match(slugifySiteId('贾维斯'), /^site-[a-z0-9]+$/);
});

test('4-tier admin capabilities and role delegation hierarchy match rules', () => {
  const l1 = getRoleCapabilities('inspector');
  const l2 = getRoleCapabilities('reviewer');
  const l3 = getRoleCapabilities('senior_admin');
  const l4 = getRoleCapabilities('super_admin');

  assert.equal(l1.canAccessAdmin, true);
  assert.equal(l1.canViewReviews, false);
  assert.equal(l1.canEditSiteLinks, false);
  assert.equal(l1.canDeleteSite, false);

  assert.equal(l2.canViewReviews, true);
  assert.equal(l2.canSubmitNewSite, true);
  assert.equal(l2.canEditSiteLinks, false);
  assert.equal(l2.canManageAdmins, false);
  assert.equal(l2.canDeleteSite, false);

  assert.equal(l3.canEditSiteLinks, true);
  assert.equal(l3.canReorderSites, true);
  assert.equal(l3.canManageAdmins, true);
  assert.equal(l3.canDirectCreateSite, false);
  assert.equal(l3.canDeleteSite, false);

  assert.equal(l4.canDirectCreateSite, true);
  assert.equal(l4.canDeleteSite, true);
  assert.equal(l4.canBulkImport, true);

  assert.deepEqual(getAssignableRoles('senior_admin'), ['inspector', 'reviewer']);
  assert.deepEqual(getAssignableRoles('super_admin'), ['inspector', 'reviewer', 'senior_admin', 'super_admin']);
  assert.equal(canManageTargetAdmin('senior_admin', 'inspector'), true);
  assert.equal(canManageTargetAdmin('senior_admin', 'reviewer'), true);
  assert.equal(canManageTargetAdmin('senior_admin', 'senior_admin'), false);
  assert.equal(canManageTargetAdmin('senior_admin', 'super_admin'), false);
});

test('tiered review hierarchy enforces strict escalation across user / L1 / L2 / L3 / L4', () => {
  const base = submissionToDbRow(normalizeSiteInput(SITES[0]), '测试');
  const userSub = dbRowToSubmission({ ...base, id: 's1', submitted_by: 'u1', submitted_by_role: 'user', review_status: 'pending' });
  const l1Sub = dbRowToSubmission({ ...base, id: 's2', submitted_by: 'i1', submitted_by_role: 'inspector', review_status: 'pending' });
  const l2Sub = dbRowToSubmission({ ...base, id: 's3', submitted_by: 'r1', submitted_by_role: 'reviewer', review_status: 'pending' });
  const l3Sub = dbRowToSubmission({ ...base, id: 's4', submitted_by: 's1', submitted_by_role: 'senior_admin', review_status: 'pending' });

  // L1 cannot review anything
  assert.equal(canReviewerHandleSubmission('inspector', userSub, 'i2'), false);
  // L2 reviews user submissions only
  assert.equal(canReviewerHandleSubmission('reviewer', userSub, 'r2'), true);
  assert.equal(canReviewerHandleSubmission('reviewer', l1Sub, 'r2'), false);
  assert.equal(canReviewerHandleSubmission('reviewer', l2Sub, 'r2'), false);
  assert.equal(canReviewerHandleSubmission('reviewer', l3Sub, 'r2'), false);
  // L3 reviews user + L1 + L2, NOT L3
  assert.equal(canReviewerHandleSubmission('senior_admin', userSub, 'sa2'), true);
  assert.equal(canReviewerHandleSubmission('senior_admin', l1Sub, 'sa2'), true);
  assert.equal(canReviewerHandleSubmission('senior_admin', l2Sub, 'sa2'), true);
  assert.equal(canReviewerHandleSubmission('senior_admin', l3Sub, 'sa2'), false);
  // L4 reviews everything
  assert.equal(canReviewerHandleSubmission('super_admin', l3Sub, 'su1'), true);
});

test('schema.sql enforces 4-tier roles, links protection trigger, and RLS policies', () => {
  const schema = fs.readFileSync(resolve(__dirname, '../supabase/schema.sql'), 'utf8');
  assert.match(schema, /check \(role in \('inspector', 'reviewer', 'senior_admin', 'super_admin'\)\)/i);
  assert.match(schema, /create or replace function public\.role_level\(/i);
  assert.match(schema, /create or replace function public\.guard_site_update_fields\(\)/i);
  assert.match(schema, /create policy "sites_admin_insert"[\s\S]*?with check \(public\.is_super_admin\(\)\)/i);
  assert.match(schema, /create policy "sites_admin_delete"[\s\S]*?using \(public\.is_super_admin\(\)\)/i);

  const seed = fs.readFileSync(resolve(__dirname, '../supabase/seed.sql'), 'utf8');
  assert.ok(seed.includes(`'${VERIFIED_DATE}'`));
});
test('extractLinkKey normalizes website hosts and preserves Telegram channel/invite paths', () => {
  assert.equal(extractLinkKey('https://www.jarvisai.to/register?aff=AAA'), 'jarvisai.to');
  assert.equal(extractLinkKey('https://jarvisai.to/sign-up?aff=BBB'), 'jarvisai.to');
  assert.equal(extractLinkKey('https://t.me/xingchi66bot?start=inv_111'), 't.me/xingchi66bot');
  assert.equal(extractLinkKey('https://t.me/xingchi66bot?start=inv_222'), 't.me/xingchi66bot');
  assert.equal(extractLinkKey('https://t.me/+_xDvKsQzKqtjZGE5'), 't.me/+_xDvKsQzKqtjZGE5');
  assert.notEqual(extractLinkKey('https://t.me/iosiosa'), extractLinkKey('https://t.me/xingchi66bot'));
});

test('planImportBatch deduplicates inside batch and against existing sites in skip and update_by_id modes', () => {
  const existing = SITES.slice(0, 2); // jarvis, omniai
  const incoming = [
    // 1. Exact duplicate by ID
    { ...existing[0] },
    // 2. Different ID, same host with different aff code -> duplicate link!
    {
      id: 'jarvis-alt',
      name: '另一个名字',
      links: [{ label: '邀请', url: 'https://jarvisai.to/register?aff=OTHER', channel: 'web' }],
    },
    // 3. Different ID, same name (case/spaces) -> duplicate name!
    {
      id: 'omni-dup',
      name: '  omniai ',
      links: [{ label: '邀请', url: 'https://unique-domain-1.example.com', channel: 'web' }],
    },
    // 4. Genuine new site with duplicated intra-site URL
    {
      id: 'brand-new',
      name: '全新公益站',
      links: [
        { label: '入口1', url: 'https://newsite.example.com/reg?aff=1', channel: 'web' },
        { label: '入口2', url: 'https://newsite.example.com/reg?aff=1/', channel: 'web' },
      ],
    },
    // 5. Batch-internal duplicate of #4 by host
    {
      id: 'brand-new-2',
      name: '全新公益站镜像',
      links: [{ label: '入口', url: 'https://newsite.example.com/reg?aff=2', channel: 'web' }],
    },
  ];

  const skipPlan = planImportBatch(incoming, existing, 'skip');
  assert.equal(skipPlan.insertedCount, 1);
  assert.equal(skipPlan.updatedCount, 0);
  assert.equal(skipPlan.skipped.length, 4);
  assert.equal(skipPlan.toWrite[0].site.id, 'brand-new');
  assert.equal(skipPlan.toWrite[0].site.links.length, 1);

  const updatePlan = planImportBatch(incoming, existing, 'update_by_id');
  assert.equal(updatePlan.insertedCount, 1);
  assert.equal(updatePlan.updatedCount, 1);
  assert.equal(updatePlan.skipped.length, 3);
});

test('IMPORT_EXAMPLE_PAYLOAD validates cleanly with zero invalid entries', () => {
  const plan = planImportBatch(IMPORT_EXAMPLE_PAYLOAD.sites, SITES, 'skip');
  assert.equal(plan.invalid.length, 0);
  assert.equal(plan.insertedCount, IMPORT_EXAMPLE_PAYLOAD.sites.length);
  assert.equal(deduplicateSiteLinks(IMPORT_EXAMPLE_PAYLOAD.sites[0].links).length, 2);
});
test('models and tags parse, deduplicate, and roundtrip through DB and submission mappers', () => {
  assert.deepEqual(
    normalizeStringList('claude-sonnet-4-5, gpt-5，CLAUDE-SONNET-4-5\ngemini-2.5-pro'),
    ['claude-sonnet-4-5', 'gpt-5', 'gemini-2.5-pro']
  );

  const site = normalizeSiteInput({
    id: 'mt-test',
    name: '模型标签测试站',
    tags: ['高并发', 'Claude', 'claude'],
    models: 'gpt-5, claude-opus-4-1, gpt-5',
    links: [{ label: '邀请链接', url: 'https://mt-test.example.com', channel: 'web' }],
  });
  assert.deepEqual(site.tags, ['高并发', 'Claude']);
  assert.deepEqual(site.models, ['gpt-5', 'claude-opus-4-1']);

  const restoredSite = dbRowToSite(siteToDbRow(site, 10));
  assert.deepEqual(restoredSite.tags, ['高并发', 'Claude']);
  assert.deepEqual(restoredSite.models, ['gpt-5', 'claude-opus-4-1']);

  const restoredSub = dbRowToSubmission({ ...submissionToDbRow(site, 'note'), id: 'sub-mt' });
  assert.deepEqual(restoredSub.tags, ['高并发', 'Claude']);
  assert.deepEqual(restoredSub.models, ['gpt-5', 'claude-opus-4-1']);
});

test('schema.sql defines daily_visitors with RLS and record_daily_visit RPC', () => {
  const schema = fs.readFileSync(resolve(__dirname, '../supabase/schema.sql'), 'utf8');
  assert.match(schema, /create table if not exists public\.daily_visitors/i);
  assert.match(schema, /alter table public\.daily_visitors enable row level security/i);
  assert.match(schema, /create or replace function public\.record_daily_visit\(/i);
  assert.match(schema, /create or replace function public\.get_daily_visit_stats\(\)/i);
});
