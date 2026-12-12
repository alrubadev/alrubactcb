// أدوات مشتركة لدوال Cloudflare Pages: Resend للبريد و Supabase للتخزين
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export const clean = (v, max) => String(v ?? '').replace(/[\u0000\r]/g, '').replace(/<[^>]*>/g, '').trim().slice(0, max);

export async function sendMail(env, { subject, text, replyTo }) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'موقع مركز الربى <noreply@alrubactcb.com>',
      to: [env.MAIL_TO || 'info@alrubactcb.com'],
      subject, text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  return r.ok;
}

export async function db(env, path, init = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY).trim();
  const r = await fetch(`${String(env.SUPABASE_URL).trim().replace(/\/+$/, '')}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      // المفاتيح الجديدة (sb_secret_...) تُرسل في apikey فقط، والقديمة (JWT) في الاثنين
      ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers || {}),
    },
  });
  if (!r.ok) throw new Error('db ' + r.status);
  return r.status === 204 ? [] : r.json();
}

export const page = (msg) =>
  new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;direction:rtl;padding:40px;text-align:center"><h2>${msg}</h2><p><a href="/">العودة إلى الموقع</a></p>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } });
