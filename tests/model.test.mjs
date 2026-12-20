import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITES, VERIFIED_DATE } from '../src/data.js';
import {
  canReviewerHandleSubmission,
  dbRowToSite,
  dbRowToSubmission,
  isValidHttpUrl,
  normalizeSiteInput,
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

    const dbRow = siteToDbRow(normalized, (idx + 1) * 10);
    const restored = dbRowToSite(dbRow);
    assert.equal(restored.id, site.id);
    assert.equal(restored.name, site.name);
    assert.equal(restored.status, site.status);
    assert.equal(restored.hasCheckin, site.hasCheckin);
    assert.equal(restored.concurrencyValue, site.concurrencyValue);
    assert.deepEqual(restored.links, site.links);
    assert.equal(restored.sortOrder, (idx + 1) * 10);
  });
});

test('validateSiteInput rejects bad IDs, bad URLs, negative numbers, and empty links', () => {
  assert.equal(isValidHttpUrl('https://example.com/register'), true);
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('not-a-url'), false);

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
  const zhId = slugifySiteId('贾维斯');
  assert.match(zhId, /^site-[a-z0-9]+$/);
});

test('submission mapping and role review hierarchy work as specified', () => {
  const site = normalizeSiteInput(SITES[0]);
  const dbSub = submissionToDbRow(site, '实测可用');
  assert.equal(dbSub.site_id, site.id);
  assert.equal(dbSub.submitter_note, '实测可用');

  const userPending = dbRowToSubmission({
    ...dbSub,
    id: 'sub-1',
    submitted_by: 'uid-user',
    submitted_by_role: 'user',
    review_status: 'pending',
  });
  const adminPending = dbRowToSubmission({
    ...dbSub,
    id: 'sub-2',
    submitted_by: 'uid-admin-1',
    submitted_by_role: 'admin',
    review_status: 'pending',
  });

  // Regular admin can review user submissions, NOT admin submissions (even from another admin or self)
  assert.equal(canReviewerHandleSubmission('admin', userPending, 'uid-admin-1'), true);
  assert.equal(canReviewerHandleSubmission('admin', adminPending, 'uid-admin-1'), false);
  assert.equal(canReviewerHandleSubmission('admin', adminPending, 'uid-admin-2'), false);

  // Super admin can review both user and admin submissions
  assert.equal(canReviewerHandleSubmission('super_admin', userPending, 'uid-super'), true);
  assert.equal(canReviewerHandleSubmission('super_admin', adminPending, 'uid-super'), true);

  // Regular users cannot review anything
  assert.equal(canReviewerHandleSubmission('user', userPending, 'uid-user-2'), false);
});

test('schema.sql enforces RBAC, super_admin-only insert/delete on sites, and submission trigger/RPC', () => {
  const schema = fs.readFileSync(resolve(__dirname, '../supabase/schema.sql'), 'utf8');
  assert.match(schema, /alter table public\.sites enable row level security/i);
  assert.match(schema, /alter table public\.site_submissions enable row level security/i);
  assert.match(schema, /create or replace function public\.is_super_admin\(\)/i);
  assert.match(schema, /create or replace function public\.prepare_site_submission\(\)/i);
  assert.match(schema, /create or replace function public\.review_submission\(/i);
  assert.match(schema, /create or replace function public\.set_admin_role_by_email\(/i);
  assert.match(schema, /create policy "sites_admin_insert"[\s\S]*?with check \(public\.is_super_admin\(\)\)/i);
  assert.match(schema, /create policy "sites_admin_delete"[\s\S]*?using \(public\.is_super_admin\(\)\)/i);

  const seed = fs.readFileSync(resolve(__dirname, '../supabase/seed.sql'), 'utf8');
  assert.ok(seed.includes(`'${VERIFIED_DATE}'`));
  for (const site of SITES) {
    assert.ok(seed.includes(`'${site.id}'`), `seed.sql missing site id ${site.id}`);
  }
});