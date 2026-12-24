// حماية واجهات الموقع: حد لعدد طلبات الكتابة من نفس الجهاز في الساعة، وسجل للأخطاء غير المتوقعة
// يعمل قبل كل /api/* ولا يغيّر سلوك أي واجهة؛ وإذا لم تُنشأ جداول المرحلة الرابعة بعد يتجاوز الحماية بهدوء
import { db, json, sha256 } from '../_lib.js';

// المسار: الحد الأقصى في الساعة لكل جهاز (لطلبات POST/PUT/PATCH/DELETE فقط)
const LIMITS = [
  ['/api/send', 12], ['/api/feedback', 10], ['/api/reviews', 6], ['/api/library/order', 10], ['/api/contest', 40],
  ['/api/account', 60], ['/api/lms', 300], ['/api/courses', 30], ['/api/admin-reset', 6], ['/api/track', 900], ['/api/err', 120], ['/api/trainer', 80],
  ['/api/edu/login', 40], ['/api/edu/otp', 40], ['/api/edu/register', 10], ['/api/edu', 900],
];
const SKIP = ['/api/admin/', '/api/mail-events', '/api/cron/'];

export async function onRequest(ctx) {
  const { request, env } = ctx, u = new URL(request.url), p = u.pathname;
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  const rule = write && !SKIP.some((s) => p.startsWith(s)) && LIMITS.find(([k]) => p === k || p.startsWith(k + '/'));
  if (rule && env.SUPABASE_URL) {
    try {
      const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip') || '0';
      const key = rule[0] + ':' + (await sha256(ip + '|ctcb')).slice(0, 22);
      const since = new Date(Date.now() - 3600e3).toISOString();
      const hits = (await db(env, `ctcb_hits?key=eq.${encodeURIComponent(key)}&at=gt.${encodeURIComponent(since)}&select=at&limit=${rule[1] + 1}`)) || [];
      if (hits.length >= rule[1]) return json({ ok: false, error: 'rate', detail: 'طلبات كثيرة من جهازك خلال وقت قصير، حاول بعد قليل.' }, 429);
      ctx.waitUntil((async () => {
        await db(env, 'ctcb_hits', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key, at: new Date().toISOString() }) });
        if (Math.random() < 0.02) await db(env, `ctcb_hits?at=lt.${encodeURIComponent(new Date(Date.now() - 2 * 864e5).toISOString())}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      })().catch(() => {}));
    } catch (e) { /* الجدول غير موجود بعد: لا نمنع الطلب */ }
  }
  let res;
  try { res = await ctx.next(); }
  catch (e) { res = json({ ok: false, error: 'server' }, 500); logErr(ctx, p, request.method, 500, String((e && e.stack) || e)); return res; }
  if (res.status >= 500 && p !== '/api/err') {
    let detail = '';
    try { detail = (await res.clone().text()).slice(0, 600); } catch (e) {}
    logErr(ctx, p, request.method, res.status, detail);
  }
  return res;
}

function logErr(ctx, path, method, status, detail) {
  const { env } = ctx;
  if (!env.SUPABASE_URL) return;
  ctx.waitUntil(db(env, 'ctcb_errors', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ src: 'server', path: path.slice(0, 200), method, status, msg: String(detail).slice(0, 1500), ua: String(ctx.request.headers.get('user-agent') || '').slice(0, 200) }) }).catch(() => {}));
}
