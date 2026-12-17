// أدوات مشتركة لدوال Cloudflare Pages: Resend للبريد و Supabase للتخزين
export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export const clean = (v, max) => String(v ?? '').replace(/[\u0000\r]/g, '').replace(/<[^>]*>/g, '').trim().slice(0, max);


// ===== توقيع رسائل المركز: يُضاف تلقائياً في نهاية كل رسالة يرسلها الموقع =====
const SIGDEF = { phone: '+249 924170090', email: 'info@alrubactcb.com' };
let sigSet = null, sigAt = 0;
async function sigInfo(env) {
  if (sigSet && Date.now() - sigAt < 600000) return sigSet;
  let S = {};
  try { const r = await db(env, 'ctcb_content?select=data&key=eq.SET'); S = (r && r[0] && r[0].data) || {}; } catch (e) { S = {}; }
  sigSet = { phone: String(S.phone || SIGDEF.phone), email: String(S.email || SIGDEF.email) }; sigAt = Date.now();
  return sigSet;
}
const SITE = 'https://alrubactcb.com';
const SOC = [['فيسبوك', 'https://facebook.com/alrubactcb'], ['X', 'https://x.com/alrubactcb'], ['لينكدإن', 'https://linkedin.com/company/alrubactcb'], ['تيليجرام', 'https://t.me/alrubactcb'], ['يوتيوب', 'https://youtube.com/@alrubactcb'], ['قناة واتساب', 'https://whatsapp.com/channel/0029VbC8sXE29753AoqKta28']];
const SLOGAN = 'حيث تُبنى القدرات، وتُصنع القيادة';
const hesc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function sigText(i) {
  return `\n\n——————————\nمركز الربى للتدريب وبناء القدرات\nAl-Ruba Center for Training & Capacity Building\n«${SLOGAN}»\n\nالموقع الرسمي: ${SITE}\nالبريد: ${i.email} · واتساب: ${i.phone}\n${SOC.map(([n, u]) => `${n}: ${u}`).join('\n')}`;
}
export function sigHtml(i) {
  const wa = 'https://wa.me/' + String(i.phone).replace(/\D/g, '');
  const a = (u, t, st = '') => `<a href="${u}" style="color:#16362d;text-decoration:none;${st}">${t}</a>`;
  return `<table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" style="margin-top:26px;border-top:3px solid #f5ad48;padding-top:14px;font-family:Tahoma,Arial,sans-serif;color:#1d2b26;max-width:620px;width:100%"><tr>
<td style="vertical-align:middle;padding-left:16px;width:130px"><a href="${SITE}"><img src="${SITE}/assets/logo-full.png" width="120" alt="مركز الربى للتدريب وبناء القدرات" style="display:block;border:0;width:120px;height:auto"></a></td>
<td style="vertical-align:middle;border-right:1px solid #d9d2bd;padding-right:16px;font-size:13px;line-height:1.75">
<div style="font-size:15px;font-weight:bold;color:#16362d">مركز الربى للتدريب وبناء القدرات</div>
<div style="font-size:12px;color:#5d6b3a;text-align:right" dir="ltr">Al-Ruba Center for Training &amp; Capacity Building</div>
<div style="font-size:13.5px;color:#b9802a;font-weight:bold;margin:4px 0 6px">«${SLOGAN}»</div>
<div>${a(SITE, 'alrubactcb.com', 'font-weight:bold')} &nbsp;·&nbsp; ${a('mailto:' + hesc(i.email), hesc(i.email))} &nbsp;·&nbsp; ${a(wa, `<span dir="ltr">${hesc(i.phone)}</span>`)}</div>
<div style="margin-top:4px">${SOC.map(([n, u]) => a(u, n, 'color:#5d6b3a')).join(' &nbsp;|&nbsp; ')}</div>
</td></tr></table>`;
}
// يحوّل النص العادي إلى HTML بسيط (للرسائل التي لا تحمل HTML) حتى يظهر التوقيع بتنسيقه
function textHtml(t) {
  const body = hesc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#16362d">$1</a>').replace(/\n/g, '<br>');
  return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.9;color:#1d2b26;max-width:620px;text-align:right">${body}</div>`;
}
async function withSig(env, m) {
  if (m.noSig) return m;
  const i = await sigInfo(env);
  const text = String(m.text || '') + sigText(i);
  const html = (m.html ? m.html : textHtml(m.text || '')) + sigHtml(i);
  return { ...m, text, html };
}

export async function sendMail(env, msg) {
  const { subject, text, html, replyTo, to } = await withSig(env, msg);
  try {
  const r = await fetch(env.RESEND_API_URL || 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'موقع مركز الربى <noreply@alrubactcb.com>',
      to: [].concat(to || env.MAIL_TO || 'info@alrubactcb.com'),
      subject, text, ...(html ? { html } : {}),
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
  return r.ok;
  } catch (e) { return false; }
}

// إرسال دفعات (حتى 100 رسالة في الطلب) عبر Resend
export async function sendBatch(env, mails) {
  const url = (env.RESEND_API_URL || 'https://api.resend.com/emails').replace(/\/+$/, '') + '/batch';
  const from = env.MAIL_FROM || 'موقع مركز الربى <noreply@alrubactcb.com>';
  let sent = 0;
  mails = await Promise.all(mails.map((m) => withSig(env, m)));
  for (let i = 0; i < mails.length; i += 100) {
    const part = mails.slice(i, i + 100).map((m) => ({ from, to: [m.to], subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}), ...(m.headers ? { headers: m.headers } : {}) }));
    try {
      const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(part) });
      if (r.ok) sent += part.length;
    } catch (e) { /* نكمل بقية الدفعات */ }
  }
  return sent;
}

// توقيع HMAC لجلسات الأعضاء وروابط إلغاء الاشتراك
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const secretOf = (env) => String(env.MEMBER_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || 'ctcb') + '|ctcb-members';
export async function hmac(env, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secretOf(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
export async function sha256(msg) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(msg))); }
export async function signToken(env, data) {
  const body = b64u(enc.encode(JSON.stringify(data)));
  return body + '.' + (await hmac(env, body));
}
export async function readToken(env, tok) {
  const [body, sig] = String(tok || '').split('.');
  if (!body || !sig || sig !== (await hmac(env, body))) return null;
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
    return d.exp > Date.now() ? d : null;
  } catch (e) { return null; }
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
  const txt = await r.text();
  return txt ? JSON.parse(txt) : [];
}

export const page = (msg) =>
  new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;direction:rtl;padding:40px;text-align:center"><h2>${msg}</h2><p><a href="/">العودة إلى الموقع</a></p>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } });

const sbBase = (env) => String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const sbHeaders = (key) => ({ apikey: key, ...(key.startsWith('sb_') ? {} : { Authorization: `Bearer ${key}` }) });

// رفع ملف إلى مخزن الصور العام ctcb وإرجاع رابطه
export async function upload(env, path, body, type) {
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const r = await fetch(`${sbBase(env)}/storage/v1/object/ctcb/${path}`, {
    method: 'POST', body,
    headers: { ...sbHeaders(key), 'content-type': type, 'x-upsert': 'true', 'cache-control': '31536000' },
  });
  if (!r.ok) throw new Error('upload ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return `${sbBase(env)}/storage/v1/object/public/ctcb/${path}`;
}

// التحقق من دخول المدير: رمز Supabase صالح + بريد ضمن ADMIN_EMAILS
export async function authAdmin(env, request) {
  const tok = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!tok || !env.SUPABASE_URL) return null;
  const pub = String(env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const r = await fetch(`${sbBase(env)}/auth/v1/user`, { headers: { apikey: pub, Authorization: `Bearer ${tok}` } });
  if (!r.ok) return null;
  const u = await r.json();
  const allow = String(env.ADMIN_EMAILS || '').toLowerCase().split(/[,\s]+/).filter(Boolean);
  const email = String(u.email || '').toLowerCase();
  return allow.includes(email) ? { email } : null;
}

// بيانات إضافية للشهادة تُحفظ في آخر حقل الملاحظة بعد @@ (لا تحتاج تعديل الجدول)
export function certMeta(note) {
  const s = String(note || ''); const i = s.indexOf('@@{');
  if (i < 0) return { note: s, meta: null };
  let meta = null; try { meta = JSON.parse(s.slice(i + 2)); } catch (e) { meta = null; }
  return { note: s.slice(0, i).trim(), meta: meta && typeof meta === 'object' ? meta : null };
}
export function cleanMeta(m) {
  if (!m || typeof m !== 'object') return null;
  const c = (v, n) => String(v ?? '').replace(/[\u0000\r\n<>]/g, ' ').trim().slice(0, n);
  const d = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '');
  const r = { k: m.k === 'tr' ? 'tr' : 'cr' };
  const ts = c(m.ts, 80); if (/^[a-z0-9-]+$/.test(ts)) r.ts = ts;
  if (m.lang === 'en' || m.lang === 'bi') r.lang = m.lang;
  if (['cr', 'ws', 'cf', 'tr', 'ta'].includes(m.ct)) r.ct = m.ct;
  for (const k of ['ft', 'fn', 'fb']) { const v = String(m[k] || ''); if (/^[A-Za-z]{2,20}$/.test(v)) r[k] = v; }
  for (const k of ['zt', 'zn', 'zb']) { const v = Math.round(+m[k] || 0); if (v >= 40 && v <= 250 && v !== 100) r[k] = v; }
  for (const k of ['sgT', 'sgM']) { const v = String(m[k] || '').trim(); if (/^https?:\/\/[^\s"'<>]+$/.test(v) && v.length < 500) r[k] = v; }
  for (const [k, n] of [['place', 120], ['org', 160], ['tn', 120], ['desc', 400], ['ne', 160], ['pe', 200], ['de', 400], ['ie', 200], ['tne', 120], ['ti', 120], ['tie', 120], ['mn', 120], ['mne', 120], ['mt', 120], ['mte', 120], ['it', 160], ['ite', 160], ['oge', 160], ['ple', 120], ['ld', 160], ['lde', 160], ['tl', 60], ['tle', 60]]) { const v = c(m[k], n); if (v) r[k] = v; }
  for (const k of ['from', 'to', 'pf', 'pt']) { const v = d(m[k]); if (v) r[k] = v; }
  for (const k of ['hours', 'n']) { const v = Math.round(+m[k] || 0); if (v > 0 && v < 100000) r[k] = v; }
  return r;
}
