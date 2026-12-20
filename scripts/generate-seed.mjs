import fs from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITES, VERIFIED_DATE } from '../src/data.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(__dirname, '../supabase/seed.sql');

function sqlStr(val) {
  return "'" + String(val ?? '').replace(/'/g, "''") + "'";
}

function sqlIntOrNull(val) {
  return val === null || val === undefined ? 'null' : String(Number(val));
}

const lines = [
  '-- Initial catalog seed generated from src/data.js',
  '-- Idempotent: safe to re-run in Supabase SQL Editor.',
  '',
  'insert into public.site_meta (key, value) values',
  `  ('verified_date', ${sqlStr(VERIFIED_DATE)})`,
  'on conflict (key) do update set value = excluded.value;',
  '',
  'insert into public.sites (',
  '  id, name, subtitle, status, category, has_checkin, checkin_score,',
  '  checkin_highlight, concurrency_value, signup_bonus, daily_checkin,',
  '  invite_reward, concurrency, links, sort_order',
  ') values',
];

const values = SITES.map((site, idx) => {
  const sortOrder = (idx + 1) * 10;
  const linksJson = JSON.stringify(site.links ?? []);
  return `  (${sqlStr(site.id)}, ${sqlStr(site.name)}, ${sqlStr(site.subtitle)}, ${sqlStr(site.status)}, ${sqlStr(site.category)}, ${site.hasCheckin ? 'true' : 'false'}, ${Number(site.checkinScore) || 0}, ${sqlStr(site.checkinHighlight)}, ${sqlIntOrNull(site.concurrencyValue)}, ${sqlStr(site.signupBonus)}, ${sqlStr(site.dailyCheckin)}, ${sqlStr(site.inviteReward)}, ${sqlStr(site.concurrency)}, ${sqlStr(linksJson)}::jsonb, ${sortOrder})`;
});

lines.push(values.join(',\n'));
lines.push('on conflict (id) do update set');
lines.push('  name = excluded.name,');
lines.push('  subtitle = excluded.subtitle,');
lines.push('  status = excluded.status,');
lines.push('  category = excluded.category,');
lines.push('  has_checkin = excluded.has_checkin,');
lines.push('  checkin_score = excluded.checkin_score,');
lines.push('  checkin_highlight = excluded.checkin_highlight,');
lines.push('  concurrency_value = excluded.concurrency_value,');
lines.push('  signup_bonus = excluded.signup_bonus,');
lines.push('  daily_checkin = excluded.daily_checkin,');
lines.push('  invite_reward = excluded.invite_reward,');
lines.push('  concurrency = excluded.concurrency,');
lines.push('  links = excluded.links,');
lines.push('  sort_order = excluded.sort_order;');
lines.push('');

fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(`Wrote ${SITES.length} sites to ${outPath}`);