// حسابات زوار الموقع: إنشاء حساب بالاسم والهاتف والبريد، والدخول برمز يصل إلى البريد (بلا كلمة مرور)
// هذه الحسابات لمتابعة الأخبار والملف التدريبي فقط، وهي منفصلة عن التسجيل في الدورات وعن دخول لوحة التحكم
import { json, db, clean, sendMail, hmac, signToken, readToken, page, upload, uploadPrivate, signedUrl } from '../../_lib.js';
import { eligibility, isReg, loadCourse, state } from '../../_lms.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAY = 864e5;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const enc = (v) => encodeURIComponent(v);

async function member(env, email) {
  const r = await db(env, `ctcb_members?email=eq.${enc(email)}&select=*`);
  return r && r[0];
}

async function sendCode(env, m, lang) {
  if (m.code_sent_at && Date.now() - new Date(m.code_sent_at).getTime() < 45e3) return 'wait';
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  await db(env, `ctcb_members?id=eq.${m.id}`, {
    method: 'PATCH', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ code_hash: await hmac(env, `code:${m.email}:${code}`), code_exp: new Date(Date.now() + 10 * 60e3).toISOString(), code_tries: 0, code_sent_at: new Date().toISOString() }),
  });
  const ar = lang !== 'en';
  const text = ar
    ? `مرحباً ${m.name}،\n\nرمز الدخول إلى حسابك في موقع مركز الربى للتدريب وبناء القدرات:\n\n${code}\n\nالرمز صالح لمدة 10 دقائق. إن لم تطلب هذا الرمز فتجاهل الرسالة.\n\nYour Al-Ruba Center sign-in code: ${code} (valid for 10 minutes)`
    : `Hello ${m.name},\n\nYour Al-Ruba Center sign-in code is:\n\n${code}\n\nIt is valid for 10 minutes. If you did not request it, ignore this email.`;
  const html = `<div dir="${ar ? 'rtl' : 'ltr'}" style="font-family:Tahoma,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e3e0d6;border-radius:12px;color:#16362d"><h2 style="margin:0 0 12px">${ar ? 'رمز الدخول إلى حسابك' : 'Your sign-in code'}</h2><p>${ar ? 'مرحباً' : 'Hello'} ${m.name.replace(/[<>&]/g, '')}،</p><p style="font-size:34px;letter-spacing:8px;font-weight:bold;text-align:center;background:#fdf3df;border-radius:10px;padding:14px;margin:18px 0;direction:ltr">${code}</p><p style="color:#666;font-size:13px">${ar ? 'الرمز صالح لمدة 10 دقائق. إن لم تطلبه فتجاهل الرسالة.' : 'Valid for 10 minutes. If you did not request it, ignore this email.'}</p><p style="color:#999;font-size:12px">مركز الربى للتدريب وبناء القدرات · alrubactcb.com</p></div>`;
  return (await sendMail(env, { to: m.email, subject: ar ? `رمز الدخول: ${code} · مركز الربى` : `Sign-in code: ${code} · Al-Ruba Center`, text, html })) ? 'ok' : 'mail';
}

const pub = (m) => { const { cv, ...data } = m.data || {}; return { name: m.name, email: m.email, cc: m.cc || '', phone: m.phone || '', subscribed: !!m.subscribed, created_at: m.created_at, data }; };
// السيرة الذاتية: الأصلية التي رفعها العضو، والنسخة المحدثة (ATS) التي يجهزها المركز — لا تظهر المحدثة إلا لمن رفع الأصلية
const cvPub = (m) => { const cv = (m.data && m.data.cv) || {}, o = cv.orig; return { on: true, orig: o ? { name: o.name, at: o.at, size: o.size } : null, ats: o && cv.ats && cv.ats.pub ? cv.ats : null, state: !o ? 'none' : cv.ats && cv.ats.pub ? 'ready' : 'review' }; };

export async function onRequest({ request, env, params }) {
  const route = [].concat(params.path || []).join('/');
  const method = request.method, u = new URL(request.url);
  const body = async () => { try { return await request.json(); } catch (e) { return {}; } };

  try {
    // إلغاء الاشتراك في النشرة من رابط البريد
    if (route === 'unsub' && method === 'GET') {
      const e = String(u.searchParams.get('e') || '').toLowerCase();
      if (!EMAIL.test(e) || u.searchParams.get('s') !== (await hmac(env, 'unsub:' + e))) return page('الرابط غير صالح');
      await db(env, `ctcb_members?email=eq.${enc(e)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ subscribed: false }) });
      return page('تم إلغاء اشتراكك في نشرة مركز الربى. يمكنك إعادة الاشتراك من صفحة حسابك متى شئت.');
    }

    if (method === 'POST' && route === 'signup') {
      const b = await body();
      if (b.website) return json({ ok: true, step: 'code' });
      const name = clean(b.name, 120), email = clean(b.email, 160).toLowerCase(), cc = clean(b.cc, 6).replace(/[^\d+]/g, ''), phone = clean(b.phone, 20).replace(/\D/g, '');
      if (name.length < 3 || !EMAIL.test(email) || !/^\+\d{1,4}$/.test(cc) || phone.length < 6 || phone.length > 14) return json({ ok: false, error: 'invalid' }, 400);
      let m = await member(env, email);
      if (m && m.verified) return json({ ok: false, error: 'exists' }, 409);
      const row = { name, email, cc, phone, subscribed: b.subscribed !== false };
      if (m) await db(env, `ctcb_members?id=eq.${m.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      else await db(env, 'ctcb_members', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      m = await member(env, email);
      const r = await sendCode(env, m, b.lang);
      return r === 'mail' ? json({ ok: false, error: 'mail' }, 502) : json({ ok: true, step: 'code' });
    }

    if (method === 'POST' && route === 'code') {
      const b = await body(), email = clean(b.email, 160).toLowerCase();
      if (!EMAIL.test(email)) return json({ ok: false, error: 'invalid' }, 400);
      const m = await member(env, email);
      if (!m) { await wait(300); return json({ ok: false, error: 'nouser' }, 404); }
      const r = await sendCode(env, m, b.lang);
      if (r === 'wait') return json({ ok: false, error: 'wait' }, 429);
      return r === 'mail' ? json({ ok: false, error: 'mail' }, 502) : json({ ok: true, step: 'code' });
    }

    if (method === 'POST' && route === 'verify') {
      const b = await body(), email = clean(b.email, 160).toLowerCase(), code = String(b.code || '').replace(/\D/g, '');
      await wait(350);
      const m = EMAIL.test(email) && (await member(env, email));
      if (!m || !m.code_hash || new Date(m.code_exp).getTime() < Date.now() || (m.code_tries || 0) >= 5) return json({ ok: false, error: 'expired' }, 400);
      if (m.code_hash !== (await hmac(env, `code:${email}:${code}`))) {
        await db(env, `ctcb_members?id=eq.${m.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code_tries: (m.code_tries || 0) + 1 }) });
        return json({ ok: false, error: 'code' }, 400);
      }
      await db(env, `ctcb_members?id=eq.${m.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code_hash: null, code_exp: null, code_tries: 0, verified: true, last_login: new Date().toISOString() }) });
      if (!m.verified) await sendMail(env, { subject: `حساب جديد في الموقع - ${m.name}`, text: `أنشأ زائر حساباً في موقع المركز:\n\nالاسم: ${m.name}\nالبريد: ${m.email}\nالهاتف: ${m.cc} ${m.phone}\nالاشتراك في النشرة: ${m.subscribed ? 'نعم' : 'لا'}` });
      return json({ ok: true, token: await signToken(env, { id: m.id, e: m.email, exp: Date.now() + 120 * DAY }) });
    }

    // ما يلي يتطلب جلسة عضو
    const sess = await readToken(env, (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
    if (!sess) return json({ ok: false, error: 'auth' }, 401);
    const rows = await db(env, `ctcb_members?id=eq.${sess.id}&select=*`);
    const m = rows && rows[0];
    if (!m || m.email !== sess.e) return json({ ok: false, error: 'auth' }, 401);

    if (route === 'me' && method === 'GET') {
      const em = m.email;
      const RQ = 'id,kind,message,status,created_at';
      const fbq = db(env, `ctcb_feedback?email=eq.${enc(em)}&select=id,kind,subject,body,status,reply,replied_at,created_at&order=created_at.desc&limit=100`).catch(() => null);
      const [rq, ce, en, rt] = await Promise.all([
        db(env, `ctcb_requests?email=ilike.${enc(em)}&select=${RQ},meta,log,files,updated_at&order=created_at.desc&limit=60`).catch(() => db(env, `ctcb_requests?email=ilike.${enc(em)}&select=${RQ},meta&order=created_at.desc&limit=60`)).catch(() => db(env, `ctcb_requests?email=ilike.${enc(em)}&select=${RQ}&order=created_at.desc&limit=60`).catch(() => [])),
        db(env, `ctcb_certs?email=ilike.${enc(em)}&select=code,name,program,duration,issued,file,note&order=issued.desc`).catch(() => []),
        db(env, `ctcb_enrollments?email=eq.${enc(em)}&select=course_id,status,progress,cert_code,created_at,completed_at&order=created_at.desc`).catch(() => null),
        db(env, `ctcb_ratings?email=eq.${enc(em)}&select=kind,target,stars,comment,created_at`).catch(() => []),
      ]);
      const mine = (x) => String(x.email || em).toLowerCase() === em;
      // الكورسات المسجلة التي التحق بها بحسابه وتقدّمه فيها
      const lms = [];
      for (const e of en || []) { const c = await loadCourse(env, e.course_id, false).catch(() => null); if (!c) continue; const st = state(c, e); lms.push({ id: c.id, t: c.info.t || [c.id, c.id], tr: c.info.tr || '', pct: st.pct, n: c.lessons.length, nd: st.les.filter((x) => x.done).length, gate: c.cfg.on, complete: e.status === 'completed', cert: e.cert_code || null, enrolled: e.created_at, done: e.completed_at }); }
      let rate = { courses: [], trainers: [] };
      try { rate = await eligibility(env, m, u.origin, { req: rq || [], certs: ce || [], enr: en || [] }); } catch (e) {}
      const trAcc = await db(env, `ctcb_trainer_accounts?email=eq.${enc(em)}&active=eq.true&select=slug`).catch(() => []);
      return json({ ok: true, member: pub(m), trainer: !!(trAcc && trAcc.length), requests: (rq || []).filter(mine).map((r) => ({ id: r.id, kind: r.kind, reg: isReg(r.kind), p: r.meta && Number.isInteger(r.meta.p) ? r.meta.p : null, status: r.status || 'new', created_at: r.created_at, updated_at: r.updated_at || null, message: String(r.message || '').slice(0, 3000),
        // ما يراه صاحب الطلب من سجله: ردود الإدارة المرسلة له، وردوده هو، وتغييرات الحالة (دون الملاحظات الداخلية وأسماء الموظفين)
        log: (Array.isArray(r.log) ? r.log : []).filter((e) => e.pub || e.by === 'member' || e.act === 'status').map((e) => ({ at: e.at, act: e.act, to: e.to || null, msg: e.pub || e.by === 'member' ? e.msg || '' : '', me: e.by === 'member', file: e.file || null })),
        files: (Array.isArray(r.files) ? r.files : []).map((f) => ({ url: f.url, name: f.name, at: f.at })) })), feedback: (await fbq) || [], fbOn: (await fbq) !== null, certs: (ce || []).map(({ note, ...c }) => c), lms, lmsOn: en !== null, rate, ratings: rt || [], cv: cvPub(m) });
    }

    // رفع ملف السيرة الذاتية الأصلية (PDF أو Word) إلى المخزن الخاص
    if (route === 'cv' && method === 'POST') {
      const f = await request.formData().catch(() => null), file = f && f.get('file');
      if (!file || typeof file === 'string') return json({ ok: false, error: 'invalid' }, 400);
      const ext = { 'application/pdf': 'pdf', 'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx' }[file.type] || (/\.(pdf|docx?)$/i.exec(file.name || '') || [])[1];
      if (!ext || file.size > 5 * 1024 * 1024 || file.size < 200) return json({ ok: false, error: 'file' }, 400);
      const type = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }[ext.toLowerCase()];
      const rnd = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      let path; try { path = await uploadPrivate(env, `cv/${m.id}/${rnd}.${ext.toLowerCase()}`, await file.arrayBuffer(), type); } catch (e) { return json({ ok: false, error: 'store' }, 500); }
      const data = m.data || {}, cv = data.cv || {}, first = !cv.orig;
      cv.orig = { path, name: clean(file.name, 120) || `cv.${ext}`, size: file.size, at: new Date().toISOString() };
      await db(env, `ctcb_members?id=eq.${m.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: { ...data, cv } }) });
      try { await sendMail(env, { subject: `${first ? 'سيرة ذاتية جديدة' : 'تحديث سيرة ذاتية'} - ${m.name}`, text: `رفع ${m.name} (${m.email}) ملف سيرته الذاتية لتجهيز نسخة متوافقة مع أنظمة ATS.\n\nلوحة التحكم ← الكوادر والسير الذاتية`, replyTo: m.email }); } catch (e) {}
      return json({ ok: true, cv: cvPub({ ...m, data: { ...data, cv } }) });
    }
    if (route === 'cv' && method === 'GET') {
      const o = m.data && m.data.cv && m.data.cv.orig; if (!o) return json({ ok: false, error: 'not found' }, 404);
      const url = await signedUrl(env, o.path, 600).catch(() => null);
      return url ? json({ ok: true, url }) : json({ ok: false, error: 'store' }, 500);
    }

    // إرفاق إيصال الدفع لطلب تسجيل يخص صاحب الحساب
    if (route === 'receipt' && method === 'POST') {
      const f = await request.formData(), id = String(f.get('id') || ''), file = f.get('file');
      if (!/^[0-9a-f-]{36}$/.test(id) || !file || typeof file === 'string') return json({ ok: false, error: 'invalid' }, 400);
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[file.type];
      if (!ext || file.size > 5 * 1024 * 1024) return json({ ok: false, error: 'file' }, 400);
      const [rq] = (await db(env, `ctcb_requests?id=eq.${id}&select=id,kind,name,email,message`)) || [];
      if (!rq || String(rq.email || '').toLowerCase() !== m.email.toLowerCase() || !/تسجيل|registration/i.test(rq.kind || '')) return json({ ok: false, error: 'not found' }, 404);
      const rnd = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const url = await upload(env, `receipts/${new Date().toISOString().slice(0, 7)}/${rnd}.${ext}`, await file.arrayBuffer(), file.type);
      const line = `إيصال الدفع / Payment receipt (${new Date().toISOString().slice(0, 10)}): ${url}`;
      await db(env, `ctcb_requests?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ message: String(rq.message || '') + '\n\n' + line, status: 'new' }) });
      try { const [r2] = (await db(env, `ctcb_requests?id=eq.${id}&select=log,files`)) || []; const at = new Date().toISOString(), fe = { url, name: 'إيصال الدفع', at };
        await db(env, `ctcb_requests?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ files: [...((r2 && r2.files) || []), fe], log: [...((r2 && r2.log) || []), { at, by: 'member', act: 'receipt', msg: 'أرفق إيصال الدفع', file: fe }], updated_at: at }) }); } catch (e) {}
      await sendMail(env, { subject: `إيصال دفع جديد - ${m.name}`, text: `أرفق ${m.name} (${m.email}) إيصال الدفع لطلبه:\n\n${String(rq.message || '').slice(0, 600)}\n\n${line}`, replyTo: m.email });
      return json({ ok: true });
    }

    // ردّ صاحب الطلب: رسالة و/أو ملف (للطلبات التي تنتظر معلومات أو مستندات، أو أي طلب مفتوح)
    if (route === 'reqreply' && method === 'POST') {
      const f = await request.formData(), id = String(f.get('id') || ''), file = f.get('file'), msg = clean(f.get('message'), 3000);
      if (!/^[0-9a-f-]{36}$/.test(id) || (!msg && (!file || typeof file === 'string'))) return json({ ok: false, error: 'invalid' }, 400);
      const [rq] = (await db(env, `ctcb_requests?id=eq.${id}&select=*`)) || [];
      if (!rq || String(rq.email || '').toLowerCase() !== m.email.toLowerCase()) return json({ ok: false, error: 'not found' }, 404);
      if (['done', 'x'].includes(rq.status)) return json({ ok: false, error: 'closed' }, 409);
      let att = null;
      if (file && typeof file !== 'string') {
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'application/msword': 'doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx' }[file.type];
        if (!ext || file.size > 8 * 1024 * 1024) return json({ ok: false, error: 'file' }, 400);
        const rnd = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, '0')).join('');
        att = { url: await upload(env, `requests/${new Date().toISOString().slice(0, 7)}/${rnd}.${ext}`, await file.arrayBuffer(), file.type), name: clean(file.name, 120) || `file.${ext}`, at: new Date().toISOString() };
      }
      const now = new Date().toISOString(), entry = { at: now, by: 'member', act: 'reply', msg, ...(att ? { file: att } : {}) };
      const up = { log: [...(Array.isArray(rq.log) ? rq.log : []), entry], files: [...(Array.isArray(rq.files) ? rq.files : []), ...(att ? [att] : [])], updated_at: now, status: 'resp' };
      try { await db(env, `ctcb_requests?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(up) }); }
      catch (e) {
        // قبل تشغيل phase2.sql: يُلحق الرد بنص الطلب
        const line = `\n\nردّ مقدم الطلب (${now.slice(0, 10)}): ${msg}${att ? `\nمرفق: ${att.url}` : ''}`;
        await db(env, `ctcb_requests?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ message: String(rq.message || '') + line, status: 'new' }) });
      }
      await sendMail(env, { kind: 'request-response', subject: `ردّ من مقدم الطلب - ${m.name}`, text: `ردّ ${m.name} (${m.email}) على طلبه «${rq.kind || ''}»:\n\n${msg || '-'}${att ? `\n\nمرفق: ${att.url}` : ''}\n\nللمتابعة: لوحة التحكم ← الطلبات والحجوزات`, replyTo: m.email });
      return json({ ok: true, entry, file: att });
    }

    if (route === 'me' && method === 'PATCH') {
      const b = await body(), up = {};
      if (b.name !== undefined) { const v = clean(b.name, 120); if (v.length < 3) return json({ ok: false, error: 'invalid' }, 400); up.name = v; }
      if (b.cc !== undefined) { const v = clean(b.cc, 6).replace(/[^\d+]/g, ''); if (!/^\+\d{1,4}$/.test(v)) return json({ ok: false, error: 'invalid' }, 400); up.cc = v; }
      if (b.phone !== undefined) { const v = clean(b.phone, 20).replace(/\D/g, ''); if (v.length < 6 || v.length > 14) return json({ ok: false, error: 'invalid' }, 400); up.phone = v; }
      if (b.subscribed !== undefined) up.subscribed = !!b.subscribed;
      await db(env, `ctcb_members?id=eq.${m.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(up) });
      return json({ ok: true });
    }

    if (route === 'me' && method === 'DELETE') {
      await db(env, `ctcb_members?id=eq.${m.id}`, { method: 'DELETE' });
      return json({ ok: true });
    }
  } catch (e) { return json({ ok: false, error: 'server' }, 500); }
  return json({ ok: false, error: 'not found' }, 404);
}
