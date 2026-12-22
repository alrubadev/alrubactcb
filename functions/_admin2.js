// المرحلة الثانية: معالجة الطلبات والرد عليها، فريق الإدارة والصلاحيات، البريد، الترجمة، الإشعارات، المقترحات
import { json, db, clean, sendMail, PERMS, ROLES, audit } from './_lib.js';

const enc = encodeURIComponent;
const uuid = (v) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SITE = 'https://alrubactcb.com';

// ===== حالات الطلب =====
export const REQ_STATUS = {
  new: 'جديد', review: 'قيد المراجعة', info: 'بانتظار استكمال المعلومات', docs: 'بانتظار مستندات', resp: 'ردّ مقدم الطلب',
  ok: 'مقبول / حجز مؤكد', comp: 'أتمّ الدورة', done: 'تمت المتابعة (مغلق)', x: 'مرفوض / ملغى',
};
// إجراءات «الرد على الطلب»: الحالة الناتجة وعنوان الرسالة
const ACTIONS = {
  approve: { st: 'ok', subj: 'تمت الموافقة على طلبك', head: 'يسعدنا إبلاغك بالموافقة على طلبك.' },
  info: { st: 'info', subj: 'طلبك بحاجة إلى استكمال بعض المعلومات', head: 'راجعنا طلبك، ونحتاج إلى استكمال أو تعديل بعض المعلومات قبل المتابعة.' },
  docs: { st: 'docs', subj: 'مطلوب مستندات لاستكمال طلبك', head: 'لاستكمال طلبك نحتاج إلى المستندات أو الملفات التالية.' },
  reject: { st: 'x', subj: 'بخصوص طلبك المقدم إلى المركز', head: 'نشكرك على اهتمامك، ونأسف لإبلاغك بأنه تعذّر قبول طلبك في الوقت الحالي.' },
  review: { st: 'review', subj: 'طلبك قيد المراجعة', head: 'نؤكد استلام طلبك، وهو الآن قيد المراجعة لدى الفريق المختص.' },
  note: { st: null, subj: '', head: '' },
};
const hesc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const progOf = (msg) => { const m = String(msg || '').match(/^(?:البرنامج|Program)\s*:\s*(.+)$/m); return m ? m[1].trim() : ''; };

export async function reqReply(env, admin, b, request) {
  if (!uuid(b.id) || !ACTIONS[b.action]) return json({ ok: false, error: 'invalid' }, 400);
  const A = ACTIONS[b.action], msg = String(b.message || '').replace(/\u0000/g, '').trim().slice(0, 5000);
  if ((b.action === 'reject' || b.action === 'info' || b.action === 'docs' || b.action === 'note') && msg.length < 3) return json({ ok: false, error: 'invalid', detail: 'اكتب نص الرد أو السبب' }, 400);
  const [r] = (await db(env, `ctcb_requests?id=eq.${b.id}&select=*`)) || [];
  if (!r) return json({ ok: false, error: 'not found' }, 404);
  const now = new Date().toISOString();
  let mailed = false, err = null;
  const wantMail = b.action !== 'note' && b.mail !== false && EMAIL.test(r.email || '');
  if (wantMail) {
    const subject = clean(b.subject, 200) || `${A.subj} - مركز الربى للتدريب وبناء القدرات`;
    const prog = progOf(r.message), link = `${SITE}/#account-req-${r.id}`;
    const date = String(r.created_at || '').slice(0, 10);
    const ask = b.action === 'info' || b.action === 'docs';
    const text = `${r.name || ''}،\n\nالسلام عليكم ورحمة الله وبركاته،\n\n${A.head}\n\n${msg}\n\nبيانات الطلب:\nنوع الطلب: ${r.kind || ''}${prog ? `\nالبرنامج: ${prog}` : ''}\nتاريخ التقديم: ${date}\nرقم الطلب: ${String(r.id).slice(0, 8).toUpperCase()}\n\n${ask ? `يمكنك الرد واستكمال المطلوب ورفع الملفات من صفحة الطلب في حسابك على الموقع (بنفس بريدك هذا):\n${link}\nأو بالرد على هذه الرسالة مباشرة.` : `لمتابعة طلبك: ${link}`}\n\nمع خالص التحية،\nفريق مركز الربى للتدريب وبناء القدرات`;
    const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.9;color:#1d2b26;max-width:620px">
<p>${hesc(r.name || '')}،</p><p>السلام عليكم ورحمة الله وبركاته،</p><p style="font-weight:bold;color:#16362d">${hesc(A.head)}</p>
<div style="background:#f7f4ea;border-right:4px solid #f5ad48;padding:12px 16px;border-radius:8px;white-space:pre-line">${hesc(msg)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0;font-size:13.5px;color:#4d5d5b"><tr><td style="padding:2px 0 2px 12px">نوع الطلب:</td><td>${hesc(r.kind || '')}</td></tr>${prog ? `<tr><td style="padding:2px 0 2px 12px">البرنامج:</td><td>${hesc(prog)}</td></tr>` : ''}<tr><td style="padding:2px 0 2px 12px">تاريخ التقديم:</td><td>${hesc(date)}</td></tr><tr><td style="padding:2px 0 2px 12px">رقم الطلب:</td><td dir="ltr">${String(r.id).slice(0, 8).toUpperCase()}</td></tr></table>
<p><a href="${link}" style="display:inline-block;background:#16362d;color:#ffffff;text-decoration:none;padding:10px 20px;border-radius:8px">${ask ? 'استكمال الطلب ورفع الملفات' : 'متابعة الطلب'}</a></p>
${ask ? '<p style="font-size:13px;color:#666">يمكنك أيضاً الرد على هذه الرسالة مباشرة.</p>' : ''}<p>مع خالص التحية،<br>فريق مركز الربى للتدريب وبناء القدرات</p></div>`;
    const res = await sendMail(env, { to: r.email, subject, text, html, kind: 'request-reply', full: true });
    mailed = res.ok; err = res.error;
  }
  const entry = { at: now, by: admin.email, name: admin.name || '', act: b.action, ...(A.st ? { from: r.status || 'new', to: A.st } : {}), msg, mail: wantMail ? mailed : null, pub: b.action !== 'note' };
  const up = { log: [...(Array.isArray(r.log) ? r.log : []), entry], updated_at: now, ...(A.st ? { status: A.st } : {}) };
  try { await db(env, `ctcb_requests?id=eq.${r.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(up) }); }
  catch (e) {
    // قبل تشغيل phase2.sql: تُحدَّث الحالة فقط (الرد أُرسل بالبريد إن طُلب) ولا يُحفظ السجل
    if (A.st) await db(env, `ctcb_requests?id=eq.${r.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: A.st }) }).catch(() => {});
    return json({ ok: true, entry, status: A.st || r.status, mailed, mailError: err, nolog: true });
  }
  return json({ ok: true, entry, status: A.st || r.status, mailed, mailError: err });
}

// ===== فريق الإدارة =====
const sbBase = (env) => String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const svcH = (env) => { const k = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim(); return { apikey: k, ...(k.startsWith('sb_') ? {} : { Authorization: `Bearer ${k}` }), 'content-type': 'application/json' }; };
// رابط تعيين كلمة المرور يُرسل عبر Resend (لا نتعامل مع كلمات المرور إطلاقاً)
export async function passwordLink(env, email, origin) {
  // إنشاء حساب الدخول إن لم يوجد (مؤكد البريد، بلا كلمة مرور)
  await fetch(`${sbBase(env)}/auth/v1/admin/users`, { method: 'POST', headers: svcH(env), body: JSON.stringify({ email, email_confirm: true }) }).catch(() => {});
  // Supabase يقرأ رابط الرجوع من معامل الرابط redirect_to (وإلا رجع إلى Site URL)، ونرسله في الجسم أيضاً احتياطاً
  const back = `${origin}/admin/`;
  const r = await fetch(`${sbBase(env)}/auth/v1/admin/generate_link?redirect_to=${encodeURIComponent(back)}`, { method: 'POST', headers: svcH(env), body: JSON.stringify({ type: 'recovery', email, redirect_to: back, options: { redirect_to: back } }) });
  if (!r.ok) return null;
  const j = await r.json().catch(() => ({}));
  return j.action_link || (j.properties && j.properties.action_link) || null;
}
export async function sendPasswordMail(env, email, name, link, invited) {
  const t = invited ? 'دعوة للانضمام إلى لوحة تحكم مركز الربى' : 'تعيين كلمة مرور لوحة تحكم مركز الربى';
  const text = `${name || ''}${name ? '،\n\n' : ''}${invited ? 'أُضيف بريدك إلى فريق إدارة موقع مركز الربى للتدريب وبناء القدرات.' : 'وصلنا طلب لتعيين كلمة مرور حسابك في لوحة التحكم.'}\n\nلتعيين كلمة المرور افتح الرابط التالي (صالح لفترة محدودة ولمرة واحدة):\n${link}\n\nبعدها ادخل من: ${SITE}/admin/\n\nإن لم تطلب ذلك فتجاهل هذه الرسالة.`;
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.9;color:#1d2b26;max-width:560px"><h2 style="color:#16362d;margin:0 0 10px">${hesc(t)}</h2><p>${hesc(name || '')}</p><p>${invited ? 'أُضيف بريدك إلى فريق إدارة موقع مركز الربى للتدريب وبناء القدرات.' : 'وصلنا طلب لتعيين كلمة مرور حسابك في لوحة التحكم.'}</p><p><a href="${hesc(link)}" style="display:inline-block;background:#16362d;color:#fff;text-decoration:none;padding:10px 22px;border-radius:8px">تعيين كلمة المرور</a></p><p style="font-size:13px;color:#666">الرابط صالح لفترة محدودة ولمرة واحدة. إن لم تطلب ذلك فتجاهل هذه الرسالة.</p></div>`;
  return sendMail(env, { to: email, subject: t, text, html, kind: 'staff' });
}
export async function staffRoutes(env, admin, route, m, u, body, request) {
  const owners = String(env.ADMIN_EMAILS || '').toLowerCase().split(/[,\s]+/).filter(Boolean);
  if (route === 'audit' && m === 'GET') {
    const lim = Math.min(2000, parseInt(u.searchParams.get('limit'), 10) || 500);
    try { return json({ ok: true, items: await db(env, `ctcb_audit?select=*&order=at.desc&limit=${lim}`) }); } catch (e) { return json({ ok: false, error: 'nolog' }, 503); }
  }
  if (m === 'GET') {
    let items; try { items = await db(env, 'ctcb_staff?select=*&order=created_at.asc'); } catch (e) { return json({ ok: false, error: 'nostaff' }, 503); }
    return json({ ok: true, owners, items, me: admin.email });
  }
  const b = m === 'DELETE' ? {} : await body();
  const email = String(m === 'DELETE' ? u.searchParams.get('email') : b.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return json({ ok: false, error: 'invalid', detail: 'بريد غير صالح' }, 400);
  if (owners.includes(email)) return json({ ok: false, error: 'owner', detail: 'هذا حساب المالك المحدد في إعدادات Cloudflare ولا يُعدَّل من هنا' }, 400);
  if (email === admin.email) return json({ ok: false, error: 'self', detail: 'لا يمكنك تعديل صلاحيات حسابك بنفسك' }, 400);
  if (m === 'DELETE') { await db(env, `ctcb_staff?email=eq.${enc(email)}`, { method: 'DELETE' }); return json({ ok: true }); }
  if (m === 'POST' && u.pathname.endsWith('/staff') && b.link) {
    const link = await passwordLink(env, email, new URL(request.url).origin);
    if (!link) return json({ ok: false, error: 'link', detail: 'تعذّر إنشاء رابط تعيين كلمة المرور من Supabase' }, 502);
    const sent = await sendPasswordMail(env, email, b.name, link, true);
    return json({ ok: true, sent });
  }
  if (m === 'POST' || m === 'PATCH') {
    const role = ROLES[b.role] ? b.role : 'officer';
    const P = b.perms && typeof b.perms === 'object' ? b.perms : {};
    const fix = (a) => [...new Set((Array.isArray(a) ? a : []).filter((k) => PERMS[k] && k !== 'staff' && k !== 'settings'))];
    const row = { email, name: clean(b.name, 120), role, perms: role === 'super' ? {} : { add: fix(P.add), remove: fix(P.remove) }, active: b.active !== false };
    const [ex] = (await db(env, `ctcb_staff?email=eq.${enc(email)}&select=email`)) || [];
    if (ex) await db(env, `ctcb_staff?email=eq.${enc(email)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
    else await db(env, 'ctcb_staff', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...row, created_by: admin.email }) });
    let sent = null;
    if (!ex && b.invite !== false) { const link = await passwordLink(env, email, new URL(request.url).origin); sent = link ? await sendPasswordMail(env, email, row.name, link, true) : false; }
    return json({ ok: true, created: !ex, sent });
  }
  return json({ ok: false, error: 'not found' }, 404);
}

// ===== البريد: السجل، فحص سجلات النطاق، رسائل تجريبية =====
async function dns(name, type) {
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${enc(name)}&type=${type}`, { headers: { accept: 'application/dns-json' } });
    const j = await r.json(); return (j.Answer || []).filter((a) => a.type === { TXT: 16, MX: 15, CNAME: 5 }[type]).map((a) => String(a.data).replace(/^"|"$/g, '').replace(/"\s*"/g, ''));
  } catch (e) { return null; }
}
export async function mailRoutes(env, admin, route, m, u, body) {
  if (route === 'mail/log' && m === 'GET') {
    try { return json({ ok: true, items: await db(env, `ctcb_maillog?select=*&order=at.desc&limit=${Math.min(1000, parseInt(u.searchParams.get('limit'), 10) || 300)}`) }); } catch (e) { return json({ ok: false, error: 'nolog' }, 503); }
  }
  if (route === 'mail/dns' && m === 'GET') {
    const from = String(env.MAIL_FROM || 'noreply@alrubactcb.com'), dom = ((from.match(/@([^>\s]+)/) || [])[1] || 'alrubactcb.com').toLowerCase();
    const [root, dmarc, dkim, mx, sendMx, sendTxt] = await Promise.all([dns(dom, 'TXT'), dns('_dmarc.' + dom, 'TXT'), dns('resend._domainkey.' + dom, 'TXT'), dns(dom, 'MX'), dns('send.' + dom, 'MX'), dns('send.' + dom, 'TXT')]);
    const spf = (root || []).filter((x) => /^v=spf1/i.test(x)), dm = (dmarc || []).find((x) => /^v=DMARC1/i.test(x)) || '';
    const checks = [
      { k: 'spf', n: 'SPF للنطاق الرئيسي', ok: spf.length === 1, warn: spf.length > 1, val: spf.join(' | '), fix: spf.length > 1 ? 'يوجد أكثر من سجل SPF؛ ادمجها في سجل واحد.' : spf.length ? '' : `أضف سجل TXT للنطاق ${dom}: v=spf1 include:_spf.mail.hostinger.com ~all (بريد Hostinger)` },
      { k: 'dkim', n: 'DKIM لخدمة Resend', ok: !!(dkim || []).find((x) => /p=/.test(x)), val: (dkim || []).join(' ').slice(0, 90), fix: 'أضف سجل TXT باسم resend._domainkey كما يظهر في لوحة Resend ← Domains.' },
      { k: 'ret', n: 'نطاق الإرسال send (Return-Path / SPF الخاص بـ Resend)', ok: !!(sendMx || []).length, warn: !!(sendMx || []).length && !(sendTxt || []).find((x) => /spf1/i.test(x)), val: [...(sendMx || []), ...(sendTxt || [])].join(' | ').slice(0, 140), fix: (sendMx || []).length ? ((sendTxt || []).find((x) => /spf1/i.test(x)) ? '' : 'لم يظهر سجل TXT (SPF) للنطاق الفرعي send؛ تحقّق منه في لوحة Resend ← Domains.') : 'أضف سجلي MX و TXT للنطاق الفرعي send كما في لوحة Resend ← Domains.' },
      { k: 'dmarc', n: 'DMARC', ok: !!dm, warn: /p=none/i.test(dm), val: dm, fix: dm ? (/p=none/i.test(dm) ? `مضبوط بوضع المراقبة فقط. أضف عنوان التقارير ثم شدّده بعد أسبوعين من التقارير السليمة: v=DMARC1; p=quarantine; rua=mailto:info@${dom}; adkim=r; aspf=r` : (/rua=/i.test(dm) ? '' : 'يُفضّل إضافة rua=mailto:info@' + dom + ' لاستلام التقارير.')) : `أضف سجل TXT باسم _dmarc: v=DMARC1; p=none; rua=mailto:info@${dom}; adkim=r; aspf=r` },
      { k: 'mx', n: 'MX لاستقبال بريد المركز', ok: !!(mx || []).length, val: (mx || []).join(' | '), fix: 'أضف سجلات MX الخاصة بـ Hostinger.' },
    ];
    return json({ ok: true, domain: dom, from, replyTo: env.MAIL_REPLY_TO || 'info@alrubactcb.com', checks, dnsOk: root !== null });
  }
  if (route === 'mail/test' && m === 'POST') {
    const b = await body(); const to = [...new Set((Array.isArray(b.to) ? b.to : String(b.to || '').split(/[,\s]+/)).map((x) => String(x).trim().toLowerCase()).filter((x) => EMAIL.test(x)))].slice(0, 10);
    if (!to.length) return json({ ok: false, error: 'invalid', detail: 'أدخل بريداً واحداً على الأقل' }, 400);
    const out = [];
    for (const t of to) {
      const r = await sendMail(env, { to: t, kind: 'test', full: true, subject: 'رسالة تجريبية من موقع مركز الربى للتدريب وبناء القدرات', text: `هذه رسالة تجريبية لاختبار وصول بريد الموقع.\n\nأُرسلت من لوحة التحكم بتاريخ ${new Date().toISOString().slice(0, 16).replace('T', ' ')} (UTC).\nإن وصلتك في مجلد الرسائل غير المرغوبة فانقلها إلى البريد الوارد واضغط «ليست رسالة مزعجة»، فهذا يساعد على تحسين التصنيف.` });
      out.push({ to: t, ok: r.ok, id: r.id, error: r.error });
    }
    return json({ ok: true, results: out });
  }
  return json({ ok: false, error: 'not found' }, 404);
}

// ===== الترجمة المساعدة =====
// الأولوية: نموذج ذكاء اصطناعي لغوي (Claude عبر ANTHROPIC_API_KEY، أو نموذج لغوي من Workers AI)، ثم البدائل الآلية القديمة.
// النموذج اللغوي يفهم السياق: يكتب أسماء الأشخاص بحروف لاتينية بدل ترجمة معانيها، ويستخدم المصطلحات الفنية الصحيحة.
const LN = { ar: 'arabic', en: 'english', zh: 'chinese' };
const LNAME = { ar: 'Arabic', en: 'English', zh: 'Simplified Chinese' };
function trPrompt(texts, from, to, ctx) {
  return `You translate content for the website and admin of "Al-Ruba Center for Training & Capacity Building" (مركز الربى للتدريب وبناء القدرات), a professional training center in Atbara, Sudan, specialised in mining, mineral processing, gold extraction, occupational safety, management and IT.
Translate each item of the JSON array below from ${LNAME[from]} to ${LNAME[to]}.${ctx ? `
The text comes from the form field: "${ctx}".` : ''}
Rules:
- Personal names (people, authors, trainers) are NEVER translated by meaning: transliterate them as the person would write their name in ${LNAME[to]} (e.g. سياف مصطفى العوض → Sayaf Mustafa Elawad, محمد → Mohammed, عبد الله → Abdullah). Titles: د. → Dr., م. → Eng., أ.د. → Prof., أ. → Mr./Ms. only if clearly needed.
- Names of companies, places and products: use their established ${LNAME[to]} names (e.g. عطبرة → Atbara, نهر النيل → River Nile).
- Use correct professional terminology for mining, metallurgy, mineral processing and safety (e.g. استخلاص الذهب → Gold Extraction, الخامات المستعصية → refractory ores).
- Keep the meaning, tone and formatting (line breaks, bullet markers, numbers, units, URLs, emails) exactly; do not add explanations, quotes or notes.
- Titles and headings use Title Case in English.
Return ONLY a JSON array of strings with exactly ${texts.length} item(s), in the same order.

${JSON.stringify(texts)}`;
}
function parseArr(t, n) {
  const m = String(t || '').match(/\[[\s\S]*\]/); if (!m) return null;
  try { const a = JSON.parse(m[0]); return Array.isArray(a) && a.length === n ? a.map((x) => String(x ?? '')) : null; } catch (e) { return null; }
}
async function trLLM(env, texts, from, to, ctx) {
  const prompt = trPrompt(texts, from, to, ctx);
  const key = String(env.ANTHROPIC_API_KEY || '').trim();
  if (key) {
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.TRANSLATE_MODEL || 'claude-sonnet-5-5', max_tokens: 8000, temperature: 0, messages: [{ role: 'user', content: prompt }] }) });
      const j = await r.json().catch(() => null);
      const a = j && Array.isArray(j.content) ? parseArr(j.content.map((c) => c.text || '').join(''), texts.length) : null;
      if (a) return { texts: a, engine: 'claude' };
    } catch (e) { /* ننتقل للبديل */ }
  }
  if (env.AI && typeof env.AI.run === 'function') {
    try {
      const r = await env.AI.run(env.TRANSLATE_AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: [{ role: 'system', content: 'You are a precise professional translator. Output only what is asked.' }, { role: 'user', content: prompt }], max_tokens: 4000, temperature: 0 });
      const a = parseArr(r && (r.response ?? r.result?.response), texts.length);
      if (a) return { texts: a, engine: 'workers-ai-llm' };
    } catch (e) { /* ننتقل للبديل */ }
  }
  return null;
}
async function tr1(env, text, from, to) {
  if (!text.trim()) return '';
  if (env.AI && typeof env.AI.run === 'function') {
    try { const r = await env.AI.run('@cf/meta/m2m100-1.2b', { text, source_lang: from, target_lang: to }); if (r && r.translated_text) return String(r.translated_text); } catch (e) { /* ننتقل للبديل */ }
  }
  // بديل مجاني محدود: MyMemory (حتى 500 حرف للطلب)
  const parts = text.match(/[^.!؟?\n]{1,450}[.!؟?\n]?|.{1,450}/gs) || [text];
  const out = [];
  for (const p of parts) {
    if (!p.trim()) { out.push(p); continue; }
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${enc(p)}&langpair=${from}|${to === 'zh' ? 'zh-CN' : to}${env.MAIL_TO ? `&de=${enc(env.MAIL_TO)}` : ''}`);
    const j = await r.json().catch(() => null);
    if (!j || j.responseStatus !== 200) throw new Error('translate');
    out.push(String(j.responseData.translatedText || ''));
  }
  return out.join(' ').replace(/\s+\n/g, '\n').trim();
}
export async function translate(env, b) {
  const from = LN[b.from] ? b.from : 'ar', to = LN[b.to] ? b.to : 'en';
  const texts = (Array.isArray(b.texts) ? b.texts : [b.text]).slice(0, 40).map((x) => String(x ?? '').slice(0, 4000));
  const ctx = String(b.ctx || '').replace(/[*\n\r]/g, ' ').trim().slice(0, 120);
  const ai = await trLLM(env, texts, from, to, ctx);
  if (ai) return json({ ok: true, texts: ai.texts, engine: ai.engine });
  try {
    const out = [];
    for (const t of texts) {
      // ترجمة كل سطر على حدة تحافظ على القوائم والفقرات
      const lines = t.split('\n'); const tl = [];
      for (const l of lines) tl.push(l.trim() ? await tr1(env, l, from, to) : '');
      out.push(tl.join('\n'));
    }
    return json({ ok: true, texts: out, engine: 'basic' });
  } catch (e) { return json({ ok: false, error: 'translate', detail: 'تعذّرت الترجمة الآن، حاول لاحقاً' }, 502); }
}

// ===== إشعارات لوحة التحكم =====
export async function notifs(env, admin, u) {
  const since = /^\d{4}-\d\d-\d\dT/.test(u.searchParams.get('since') || '') ? u.searchParams.get('since') : new Date(Date.now() - 7 * 864e5).toISOString();
  const items = [];
  if (admin.perms.has('requests')) {
    const rq = (await db(env, `ctcb_requests?created_at=gt.${enc(since)}&select=id,kind,name,created_at&order=created_at.desc&limit=30`).catch(() => [])) || [];
    for (const r of rq) items.push({ t: 'req', id: r.id, at: r.created_at, title: `طلب جديد: ${r.kind || ''}`, sub: r.name });
    const up = (await db(env, `ctcb_requests?updated_at=gt.${enc(since)}&select=id,kind,name,log,status&order=updated_at.desc&limit=40`).catch(() => [])) || [];
    for (const r of up) for (const e of (Array.isArray(r.log) ? r.log : []).filter((x) => x.at > since)) {
      if (e.by === 'member') items.push({ t: 'resp', id: r.id, at: e.at, title: `ردّ من مقدم الطلب: ${r.name}`, sub: (e.msg || (e.file ? 'أرفق ملفاً' : '')).slice(0, 80) });
      else if (e.by !== admin.email) items.push({ t: 'st', id: r.id, at: e.at, title: `${e.name || e.by} حدّث طلب ${r.name}`, sub: e.to ? `الحالة: ${REQ_STATUS[e.to] || e.to}` : 'ملاحظة' });
    }
  }
  if (admin.perms.has('feedback')) {
    const fb = (await db(env, `ctcb_feedback?created_at=gt.${enc(since)}&select=id,name,subject,kind,created_at&order=created_at.desc&limit=20`).catch(() => [])) || [];
    for (const f of fb) items.push({ t: 'fb', id: f.id, at: f.created_at, title: `مقترح/ملاحظة جديدة: ${f.subject || ''}`, sub: f.name });
  }
  if (admin.perms.has('content')) {
    const te = (await db(env, `ctcb_trainer_edits?status=eq.pending&created_at=gt.${enc(since)}&select=id,slug,kind,created_at&limit=20`).catch(() => [])) || [];
    const KN = { profile: 'تعديل ملف تعريفي', program: 'تعديل محتوى برنامج', avail: 'تحديث أوقات متاحة', proposal: 'اقتراح برنامج جديد' };
    for (const e of te) items.push({ t: 'tre', id: e.id, at: e.created_at, title: `${KN[e.kind] || 'طلب'} من مدرب بانتظار الاعتماد`, sub: e.slug });
    const tm = (await db(env, `ctcb_trainer_msgs?sender=eq.trainer&read_admin=eq.false&created_at=gt.${enc(since)}&select=id,slug,body,created_at&limit=20`).catch(() => [])) || [];
    for (const x of tm) items.push({ t: 'trm', id: x.id, at: x.created_at, title: 'رسالة جديدة من مدرب', sub: `${x.slug}: ${String(x.body).slice(0, 60)}` });
  }
  if (admin.perms.has('library')) {
    const od = (await db(env, `ctcb_orders?created_at=gt.${enc(since)}&select=id,name,title,amount,currency,created_at&order=created_at.desc&limit=20`).catch(() => [])) || [];
    for (const o of od) items.push({ t: 'ord', id: o.id, at: o.created_at, title: `طلب شراء كتاب بانتظار الاعتماد: ${o.title || ''}`, sub: `${o.name || ''} · ${o.amount} ${o.currency}` });
  }
  items.sort((a, b) => (a.at < b.at ? 1 : -1));
  return json({ ok: true, items: items.slice(0, 40), now: new Date().toISOString() });
}

// ===== المقترحات والملاحظات (الإدارة) =====
export const FB_KINDS = { suggestion: 'مقترح', note: 'ملاحظة', complaint: 'شكوى', thanks: 'شكر وتقدير', content: 'ملاحظة على محتوى أو برنامج', tech: 'مشكلة تقنية في الموقع' };
export async function feedbackRoutes(env, admin, m, u, body) {
  if (m === 'GET') { try { return json({ ok: true, items: await db(env, 'ctcb_feedback?select=*&order=created_at.desc&limit=2000') }); } catch (e) { return json({ ok: false, error: 'nofb' }, 503); } }
  if (m === 'PATCH') {
    const b = await body(); if (!uuid(b.id)) return json({ ok: false, error: 'invalid' }, 400);
    const [f] = (await db(env, `ctcb_feedback?id=eq.${b.id}&select=*`)) || []; if (!f) return json({ ok: false, error: 'not found' }, 404);
    const up = {};
    if (['new', 'review', 'done', 'closed'].includes(b.status)) up.status = b.status;
    let mailed = null;
    if (typeof b.reply === 'string' && b.reply.trim()) {
      up.reply = b.reply.trim().slice(0, 4000); up.replied_by = admin.email; up.replied_at = new Date().toISOString(); if (!up.status) up.status = 'done';
      if (b.mail !== false && EMAIL.test(f.email)) {
        mailed = await sendMail(env, { to: f.email, kind: 'feedback', subject: `ردّ المركز على ${FB_KINDS[f.kind] || 'رسالتك'}: ${f.subject || ''}`.slice(0, 180), text: `${f.name || ''}،\n\nشكراً لتواصلك مع مركز الربى للتدريب وبناء القدرات بخصوص: «${f.subject || FB_KINDS[f.kind] || ''}».\n\n${up.reply}\n\nيمكنك متابعة مقترحاتك وملاحظاتك من «حسابي» على الموقع:\n${SITE}/#account-feedback\n\nمع خالص التحية،\nفريق مركز الربى للتدريب وبناء القدرات` });
      }
    }
    if (!Object.keys(up).length) return json({ ok: false, error: 'invalid' }, 400);
    await db(env, `ctcb_feedback?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(up) });
    return json({ ok: true, ...up, mailed });
  }
  if (m === 'DELETE' && uuid(u.searchParams.get('id'))) { await db(env, `ctcb_feedback?id=eq.${u.searchParams.get('id')}`, { method: 'DELETE' }); return json({ ok: true }); }
  return json({ ok: false, error: 'not found' }, 404);
}
