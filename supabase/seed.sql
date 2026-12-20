-- Initial catalog seed generated from src/data.js
-- Idempotent: safe to re-run in Supabase SQL Editor.

insert into public.site_meta (key, value) values
  ('verified_date', '2026-12-20')
on conflict (key) do update set value = excluded.value;

insert into public.sites (
  id, name, subtitle, status, category, has_checkin, checkin_score,
  checkin_highlight, concurrency_value, signup_bonus, daily_checkin,
  invite_reward, concurrency, links, sort_order
) values
  ('jarvis', '贾维斯', '', 'active', 'api', true, 300, '+$300/天', 100, '初始 $0', '+$300/天', '好友跨 2 天累计使用 30 次，邀请人得 $200 + MarkII 盲盒；上限 $100,000/500 人', '100', '[{"label":"邀请链接","url":"https://jarvisai.to/register?aff=QVRS7DK2M7F7","channel":"web"}]'::jsonb, 10),
  ('omniai', 'OmniAI', '', 'active', 'api', true, 288, '$288+/天', 5, '普通注册未标明（需 TG 机器人领注册邀请码）；经邀请链接注册，好友首次有效调用得 $800，累计消费满 $200 再得 $1000', '基础 $288 + 连签递增（+$10/天，断签重置）', '好友首调邀请人额外 $200；好友消费满 $200 邀请人得 1000 邀请积分', '5', '[{"label":"邀请链接","url":"https://sub.omniai.cc/register?aff=00d4bb58d46a","channel":"web"}]'::jsonb, 20),
  ('keyruo', 'keyruo', '', 'active', 'api', true, 300, '100~300/天', 5, '新人 100 积分（1 积分 = $1）', '100 积分/天，连签 3 天起 300 积分/天', '每邀请 1 人 1000 积分；阶梯 3 人 +500、5 人 +1000、10 人 +3000', '5', '[{"label":"邀请链接（TG）","url":"https://t.me/+_xDvKsQzKqtjZGE5","channel":"telegram"}]'::jsonb, 30),
  ('agentrouter', 'AgentRouter', '', 'active', 'api', true, 25, '$25/天', null, '经邀请链接好友额外 $50；直接注册未标明', '登录签到 $25/天', '现行文案邀请人 $0（历史曾有收益，疑已停发）', '未标明（RPM 动态调整）', '[{"label":"github_208114","url":"https://agentrouter.org/register?aff=4znN","channel":"web"},{"label":"linuxdo_705967","url":"https://agentrouter.org/register?aff=hYQH","channel":"web"}]'::jsonb, 40),
  ('anyrouter', 'AnyRouter', '', 'active', 'api', true, 25, '$25/天', null, '$50', '$25/天', '邀请人与好友各 $50', '未标明', '[{"label":"邀请链接","url":"https://anyrouter.top/sign-up?aff=TjHo","channel":"web"}]'::jsonb, 50),
  ('freegg', 'FreeGG', '', 'active', 'api', true, 20, '$20/天', null, '未标明', '$20/天', '未明示（统计 4 人共 $120，约 $30/人，推算）', '未标明', '[{"label":"邀请链接","url":"https://freegg.app/sign-up?aff=tRyy","channel":"web"}]'::jsonb, 60),
  ('xingchi', '星驰API', '站方拉闸中，兑换码暂时发完', 'paused', 'api', true, 300, '300/天', 10, '首次加群 1000 兑换码（当前发完）', '300/天', '好友加群后邀请人可再领一次兑换码，不限次数；公告称邀请新用户得 1000 返利', '10', '[{"label":"TG 星驰管家","url":"https://t.me/xingchi66bot?start=inv_8442779482","channel":"telegram"},{"label":"站内返利链接","url":"https://xingchiapi.com/register?aff=B77YTLZRQ4ZP","channel":"web"}]'::jsonb, 70),
  ('relayrouter', 'RelayRouter', '', 'active', 'api', false, 0, '无', null, '新人 $0.50（需联系客服申请审核）', '无', '被邀请人前 3 次充值各返 5%', '未标明', '[{"label":"邀请链接","url":"https://www.relayrouter.ai/register?aff=Z87N","channel":"web"}]'::jsonb, 80),
  ('zelwyn', 'Zelwyn', '', 'active', 'api', false, 0, '无', null, '未标明（免费组模型 ¥0 调用）', '无', '有奖励，比例未标明', '未标明', '[{"label":"邀请链接","url":"https://zelwyn.yiyu-ai.xyz/sign-up?aff=5IT9","channel":"web"}]'::jsonb, 90),
  ('12zx', '12ZX API公益站', '额度24小时到期，需每日登录续期', 'active', 'api', true, 430, '签到43算力/天', null, '新人 5 算力（1 算力 = 10 AI 代币）', '全站签到 43 算力/天（≈430 代币）', '好友注册满7天达标，邀请人得 50 算力、好友得 30 算力；里程碑另有奖励', '未标明（令牌不额外限制）', '[{"label":"邀请链接","url":"https://api.12zx.net/register?ref=2BSHN64Y","channel":"web"}]'::jsonb, 100),
  ('duduplus', 'duduplus', '额度进TG群领兑换码', 'active', 'api', true, 100, 'TG签到$100/天', 2, '注册 $0，进 TG 群领一次性兑换码', 'TG机器人每日签到 +100积分兑换$100', '邀请新用户进群得 1000 余额；返利 10%', '2', '[{"label":"邀请链接","url":"https://api.duduplus.cv/register?aff=UTZGFU2A3NX5","channel":"web"},{"label":"TG群领兑换码","url":"https://t.me/iosiosa","channel":"telegram"}]'::jsonb, 110),
  ('yeemagine', 'YeeMagine', '生图', 'active', 'image', true, 10, '+10 Credit/天', null, '10 Credit', '+10 Credit/天', '双方奖励，金额未标明', '未标明', '[{"label":"邀请链接","url":"https://demo.yeelo.fun/login?invite=D4H5DPQUFU","channel":"web"}]'::jsonb, 120)
on conflict (id) do update set
  name = excluded.name,
  subtitle = excluded.subtitle,
  status = excluded.status,
  category = excluded.category,
  has_checkin = excluded.has_checkin,
  checkin_score = excluded.checkin_score,
  checkin_highlight = excluded.checkin_highlight,
  concurrency_value = excluded.concurrency_value,
  signup_bonus = excluded.signup_bonus,
  daily_checkin = excluded.daily_checkin,
  invite_reward = excluded.invite_reward,
  concurrency = excluded.concurrency,
  links = excluded.links,
  sort_order = excluded.sort_order;
