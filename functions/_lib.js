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
// مستند HTML كامل (لغة واتجاه وعنوان ونص معاينة مخفي): بنية سليمة تحسّن تقييم الرسالة لدى مزودي البريد
function docWrap(subject, body, pre) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${hesc(subject || '')}</title></head><body style="margin:0;padding:16px;background:#ffffff">${pre ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${hesc(pre)}</div>` : ''}${body}</body></html>`;
}
async function withSig(env, m) {
  if (m.noSig) return m;
  const i = await sigInfo(env);
  const text = String(m.text || '') + sigText(i);
  const pre = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 110);
  const html = docWrap(m.subject, (m.html ? m.html : textHtml(m.text || '')) + sigHtml(i), pre);
  return { ...m, text, html };
}

// المرسل: اسم المركز الرسمي، والرد يذهب إلى بريد المركز (يحسّن الثقة ويقلل التصنيف كرسائل مزعجة)
const FROM = (env) => env.MAIL_FROM || 'مركز الربى للتدريب وبناء القدرات <noreply@alrubactcb.com>';
const REPLY = (env) => env.MAIL_REPLY_TO || 'info@alrubactcb.com';
async function mailLog(env, row) {
  try { await db(env, 'ctcb_maillog', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) }); } catch (e) { /* الجدول غير مُنشأ بعد */ }
}
export async function sendMail(env, msg) {
  const { subject, text, html, replyTo, to, headers, kind } = await withSig(env, msg);
  const dest = [].concat(to || env.MAIL_TO || 'info@alrubactcb.com');
  let ok = false, id = null, err = null;
  try {
    const r = await fetch(env.RESEND_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM(env), to: dest, subject, text, ...(html ? { html } : {}),
        reply_to: replyTo || REPLY(env),
        ...(headers ? { headers } : {}),
      }),
    });
    ok = r.ok; const j = await r.json().catch(() => ({}));
    id = j.id || null; if (!ok) err = String(j.message || j.name || r.status).slice(0, 300);
  } catch (e) { err = String(e.message || e).slice(0, 300); }
  await mailLog(env, { to_addr: dest.join(', ').slice(0, 300), subject: String(subject || '').slice(0, 300), kind: kind || null, ok, provider_id: id, status: ok ? 'sent' : 'failed', error: err });
  return msg.full ? { ok, id, error: err } : ok;
}

// إرسال دفعات (حتى 100 رسالة في الطلب) عبر Resend
export async function sendBatch(env, mails) {
  const url = (env.RESEND_API_URL || 'https://api.resend.com/emails').replace(/\/+$/, '') + '/batch';
  const from = FROM(env);
  let sent = 0;
  mails = await Promise.all(mails.map((m) => withSig(env, m)));
  for (let i = 0; i < mails.length; i += 100) {
    const part = mails.slice(i, i + 100).map((m) => ({ from, to: [m.to], reply_to: REPLY(env), subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}), ...(m.headers ? { headers: m.headers } : {}) }));
    let ok = false, ids = [], err = null;
    try {
      const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(part) });
      ok = r.ok; const j = await r.json().catch(() => ({})); ids = (j.data || []).map((x) => x.id); if (ok) sent += part.length; else err = String(j.message || r.status).slice(0, 300);
    } catch (e) { err = String(e.message || e).slice(0, 300); /* نكمل بقية الدفعات */ }
    await mailLog(env, part.map((m, k) => ({ to_addr: m.to[0], subject: m.subject, kind: 'newsletter', ok, provider_id: ids[k] || null, status: ok ? 'sent' : 'failed', error: err })));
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

// المخزن الخاص لملفات الكتب (غير عام): رفع، ورابط مؤقت موقّع بعد التحقق من الحق
export async function uploadPrivate(env, path, body, type) {
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const r = await fetch(`${sbBase(env)}/storage/v1/object/ctcb-lib/${path}`, { method: 'POST', body, headers: { ...sbHeaders(key), 'content-type': type, 'x-upsert': 'true' } });
  if (!r.ok) throw new Error('upload ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return path;
}
// حذف ملفات من المخزن الخاص (مثل مرفقات التدريب الميداني بعد انتهاء الحاجة إليها)
export async function removePrivate(env, paths) {
  const L = (paths || []).filter(Boolean); if (!L.length) return true;
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const r = await fetch(`${sbBase(env)}/storage/v1/object/ctcb-lib`, { method: 'DELETE', headers: { ...sbHeaders(key), 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: L }) });
  return r.ok;
}
export async function signedUrl(env, path, seconds, download) {
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const r = await fetch(`${sbBase(env)}/storage/v1/object/sign/ctcb-lib/${path}`, { method: 'POST', headers: { ...sbHeaders(key), 'content-type': 'application/json' }, body: JSON.stringify({ expiresIn: seconds || 600 }) });
  if (!r.ok) return null;
  const j = await r.json().catch(() => ({}));
  const u = j.signedURL || j.signedUrl; if (!u) return null;
  const full = `${sbBase(env)}/storage/v1${u.startsWith('/') ? '' : '/'}${u}`;
  return download ? full + (full.includes('?') ? '&' : '?') + 'download=' + encodeURIComponent(download) : full;
}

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

// ===== الصلاحيات (RBAC) =====
// كل صلاحية تُطبَّق على الخادم في api/admin قبل أي قراءة أو تعديل، وليس بإخفاء القوائم فقط
export const PERMS = {
  content: 'إدارة محتوى الموقع (البرامج، المدربون، الأخبار، المدونة، المنح، الدورات القادمة…)',
  courses: 'الكورسات المسجلة والاختبارات وتقدّم المتدربين',
  certs: 'إصدار الشهادات وقوالبها',
  requests: 'الطلبات والحجوزات والرد عليها، ومتقدمو التدريب الميداني، والتذكيرات',
  requests_delete: 'حذف الطلبات نهائياً',
  feedback: 'المقترحات والملاحظات والرد عليها',
  reviews: 'آراء المتدربين وتقييم الدورات والمدربين',
  members: 'أعضاء الموقع والنشرة البريدية (بيانات شخصية)',
  finance: 'مستحقات المدربين والعروض الفنية والمالية',
  mous: 'مذكرات التفاهم والشراكات',
  library: 'المكتبة الإلكترونية: الكتب وأسعارها والطلبات والمدفوعات',
  contests: 'المسابقة الشهرية: الأسئلة والمشاركات واختيار الفائزين',
  edu: 'البوابة التعليمية للطلاب: الطلاب والمقررات والمحاضرات والاختبارات والدرجات والحضور والشهادات',
  reports: 'الإحصائيات والتقارير التشغيلية',
  settings: 'الإعدادات العامة وبنية الموقع والنسخ الاحتياطي وإعدادات البريد',
  staff: 'إدارة المستخدمين والصلاحيات وسجل التدقيق',
};
export const ROLES = {
  super: { n: 'مدير الموقع', p: Object.keys(PERMS) },
  supervisor: { n: 'مشرف المحتوى والتدريب', p: ['content', 'courses', 'certs', 'requests', 'feedback', 'reviews', 'reports', 'library', 'contests', 'edu'] },
  officer: { n: 'موظف الطلبات والمتابعة', p: ['requests', 'feedback', 'reports'] },
};
export function permsOf(role, extra) {
  const set = new Set((ROLES[role] || ROLES.officer).p);
  if (role !== 'super' && extra && typeof extra === 'object') {
    for (const k of [].concat(extra.add || [])) if (PERMS[k] && k !== 'staff' && k !== 'settings') set.add(k);
    for (const k of [].concat(extra.remove || [])) set.delete(k);
  }
  return set;
}

// التحقق من دخول فريق الإدارة: رمز Supabase صالح + (بريد ضمن ADMIN_EMAILS = مدير موقع، أو حساب مفعّل في ctcb_staff)
export async function authAdmin(env, request) {
  const tok = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!tok || !env.SUPABASE_URL) return null;
  const pub = String(env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const r = await fetch(`${sbBase(env)}/auth/v1/user`, { headers: { apikey: pub, Authorization: `Bearer ${tok}` } });
  if (!r.ok) return null;
  const u = await r.json();
  const allow = String(env.ADMIN_EMAILS || '').toLowerCase().split(/[,\s]+/).filter(Boolean);
  const email = String(u.email || '').toLowerCase();
  if (!email) return null;
  if (allow.includes(email)) return { email, role: 'super', name: '', perms: permsOf('super'), owner: true };
  let st = null;
  try { [st] = (await db(env, `ctcb_staff?email=eq.${encodeURIComponent(email)}&select=*`)) || []; } catch (e) { st = null; }
  if (!st || !st.active) return null;
  return { email, role: st.role, name: st.name || '', perms: permsOf(st.role, st.perms), owner: false };
}

// سجل التدقيق (لا يُفشل العملية إن تعذّر الحفظ)
export async function audit(env, admin, action, target, detail, request) {
  try {
    await db(env, 'ctcb_audit', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ email: admin && admin.email, role: admin && admin.role, action: String(action).slice(0, 80), target: target == null ? null : String(target).slice(0, 200), detail: detail || null, ip: request ? (request.headers.get('cf-connecting-ip') || '') : '' }) });
  } catch (e) { /* الجدول غير مُنشأ بعد */ }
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

// ===== ترقيم كتب المكتبة (نفس خوارزمية لوحة التحكم) =====
// رابط الكتاب = اسم التخصص الفرعي (أو القسم) + رقم الكتاب فيه: research-1، mining-2 ...
// الرابط القديم يُحفظ في al ليتحول للجديد. يُطبَّق عند القراءة حتى قبل أن تحفظه لوحة التحكم.
const bkSlugify = (s) => String(s || '').toLowerCase().replace(/^(dr|eng|prof|mr|ms)\.?\s+/, '').replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-+|-+$/g, '');
export function numberBooks(L) {
  if (!L || !Array.isArray(L.books)) return L;
  const B = L.books.filter(Boolean);
  const grp = (b) => (bkSlugify(b.sub || b.cat || '') || 'book').slice(0, 50);
  const next = (g, skip) => 1 + Math.max(0, ...B.filter((b) => b !== skip && b.ng === g).map((b) => +b.no || 0));
  B.slice().sort((a, b) => ((a.st === 'draft') - (b.st === 'draft')) || String(a.added || '').localeCompare(String(b.added || ''))).forEach((b) => { const g = grp(b); if (b.ng !== g || !(+b.no > 0)) { b.no = next(g, b); b.ng = g; } });
  for (const b of B) {
    const cur = b.slug || b.id;
    if (new RegExp('^' + b.ng + '-' + b.no + '(-\\d+)?$').test(cur)) continue;
    let s = `${b.ng}-${b.no}`, k = 2; while (B.some((x) => x !== b && ((x.slug || x.id) === s || (x.al || []).includes(s)))) s = `${b.ng}-${b.no}-${k++}`;
    b.al = [...new Set([...(b.al || []), cur])].filter((x) => x !== s); b.slug = s;
  }
  return L;
}
