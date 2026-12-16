// تشغيل التذكيرات من خدمة جدولة خارجية (مثل cron-job.org) مرة يومياً
// الرابط: https://alrubactcb.com/api/cron/reminders?key=<CRON_SECRET>  — المفتاح يُضاف في Cloudflare بنوع Secret
import { json } from '../../_lib.js';
import { run } from '../../_remind.js';

async function handle({ request, env }) {
  const key = new URL(request.url).searchParams.get('key') || request.headers.get('x-cron-key') || '';
  if (!env.CRON_SECRET || key !== String(env.CRON_SECRET)) return json({ ok: false, error: 'auth' }, 403);
  try { return json({ ok: true, ...(await run(env, request)) }); } catch (e) { return json({ ok: false, error: 'server' }, 500); }
}
export const onRequestGet = handle;
export const onRequestPost = handle;
