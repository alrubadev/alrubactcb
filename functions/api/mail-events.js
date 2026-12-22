// أحداث التسليم من Resend (Webhook): تُسجَّل في سجل البريد (تسليم، ارتداد، بلاغ سبام، تأخير)
// في Resend ← Webhooks أضف الرابط https://alrubactcb.com/api/mail-events وضع مفتاح التوقيع في Cloudflare باسم RESEND_WEBHOOK_SECRET (نوع Secret)
import { json, db } from '../_lib.js';

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function verify(secret, id, ts, body, sigs) {
  const key = await crypto.subtle.importKey('raw', b64(String(secret).replace(/^whsec_/, '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${body}`)))));
  return String(sigs || '').split(' ').some((x) => x.split(',')[1] === mac);
}
const STATUS = { 'email.delivered': 'delivered', 'email.bounced': 'bounced', 'email.complained': 'complained', 'email.delivery_delayed': 'delayed', 'email.sent': 'sent', 'email.opened': 'opened', 'email.failed': 'failed' };

export async function onRequestPost({ request, env }) {
  const raw = await request.text();
  if (!env.RESEND_WEBHOOK_SECRET) return json({ ok: false, error: 'not configured' }, 503);
  const id = request.headers.get('svix-id'), ts = request.headers.get('svix-timestamp'), sg = request.headers.get('svix-signature');
  if (!id || !ts || Math.abs(Date.now() / 1000 - +ts) > 600 || !(await verify(env.RESEND_WEBHOOK_SECRET, id, ts, raw, sg))) return json({ ok: false, error: 'signature' }, 401);
  let ev = {}; try { ev = JSON.parse(raw); } catch (e) { return json({ ok: false }, 400); }
  const pid = ev.data && ev.data.email_id, st = STATUS[ev.type];
  if (!pid || !st) return json({ ok: true });
  try {
    const [row] = (await db(env, `ctcb_maillog?provider_id=eq.${encodeURIComponent(pid)}&select=id,events,status`)) || [];
    const e = { t: st, at: ev.created_at || new Date().toISOString(), ...(ev.data.bounce ? { why: String(ev.data.bounce.message || ev.data.bounce.subType || '').slice(0, 200) } : {}) };
    // «فُتحت» لا تُلغي «سُلّمت»، والارتداد/البلاغ يتقدم على غيره
    const rank = { sent: 1, delayed: 2, delivered: 3, opened: 4, failed: 5, bounced: 6, complained: 7 };
    if (row) await db(env, `ctcb_maillog?id=eq.${row.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ events: [...(row.events || []), e].slice(-20), status: (rank[st] || 0) >= (rank[row.status] || 0) ? st : row.status, ...(e.why ? { error: e.why } : {}) }) });
  } catch (x) { /* الجدول غير مُنشأ بعد */ }
  return json({ ok: true });
}
