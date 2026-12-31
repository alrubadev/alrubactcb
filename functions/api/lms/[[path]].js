// منظومة التعلّم للمتدرب: الالتحاق بالكورس بحسابه، فتح الدروس بالتسلسل، الاختبارات، الشهادة، والتقييم
import { json, db, clean, readToken, sendMail } from '../../_lib.js';
import { loadCourse, getEnroll, state, issueCert, eligibility } from '../../_lms.js';

const enc = encodeURIComponent;
const okId = (v) => /^[a-z0-9-]{2,80}$/.test(String(v || ''));
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; };

async function save(env, enr, up) {
  await db(env, `ctcb_enrollments?id=eq.${enr.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...up, updated_at: new Date().toISOString() }) });
  Object.assign(enr, up);
}
// الكورس كما يراه المتدرب: روابط الدروس المفتوحة فقط، وبلا أي إجابات
const isPdfUrl = (u) => /\.pdf($|\?)/i.test(u || '');
// «بعد الفيديو» تنطبق فقط على درس له فيديو فعلي؛ الدرس الذي محتواه PDF وحده يبقى ملفه متاحاً
// ملف «للقراءة فقط»: لا يُرسل رابطه للمتدرب، بل يُعرض داخل الموقع عبر /api/lms/pdf بعد التحقق من التحاقه
const roSrc = (l) => (l.kind === 'file' || isPdfUrl(l.url) ? l.url || '' : l.att || '');
const pdfAfter = (c, l) => (c.info && c.info.pdf) === 'after' && !!l.url && l.kind !== 'file' && !isPdfUrl(l.url);
// هل سجّل هذا البريد في الكورس (من حسابه)؟
async function isReg(env, em, id) {
  try { const r = (await db(env, `ctcb_requests?email=eq.${encodeURIComponent(em)}&meta->>c=eq.${encodeURIComponent(id)}&select=id&limit=1`)) || []; if (r.length) return true; } catch (e) {}
  try { const r = (await db(env, `ctcb_requests?email=eq.${encodeURIComponent(em)}&select=meta&order=created_at.desc&limit=200`)) || []; return r.some((x) => x.meta && x.meta.c === id); } catch (e) { return false; }
}
function view(c, enr) {
  const st = state(c, enr);
  return {
    id: c.id, cfg: { on: c.cfg.on, n: c.cfg.n, pass: c.cfg.pass, tries: c.cfg.tries, fpass: c.cfg.fpass, ftries: c.cfg.ftries, cert: c.cfg.cert },
    // ملف PDF المرافق: متاح دائماً، أو (إن اختارت الإدارة ذلك) لا يُرسل إلا بعد أن يؤكد المتدرب مشاهدة فيديو المحاضرة
    lessons: c.lessons.map((l, k) => { const s = st.les[k]; const hold = !s.locked && !!l.att && pdfAfter(c, l) && !s.viewed && !s.done; const ro = !!l.ro && !!roSrc(l), rv = l.kind === 'file' || isPdfUrl(l.url);
      // ملف بلغة ثانية: يُرسل رابطه، أو يُعرض داخل الموقع فقط إن كانت المحاضرة «للقراءة فقط»
      const alt = !s.locked && !hold && l.alt ? (l.ro ? { altRo: 1, alL: l.alL || 'ar' } : { alt: l.alt, alL: l.alL || 'ar' }) : {};
      return { id: l.id, t: l.t, kind: l.kind || 'video', dur: l.dur || '', ...alt, ...(s.locked ? {} : { url: ro && rv ? '' : l.url || '', ...(l.att && !hold && !(ro && !rv) ? { att: l.att } : {}) }), ...(ro && !s.locked && !hold ? { ro: rv ? 'url' : 'att' } : {}), ...(hold ? { pdfHold: true } : {}), ...s }; }),
    fin: st.fin, complete: st.complete, pct: st.pct, status: enr.status, cert: enr.cert_code || null, enrolled: enr.created_at,
  };
}
// يتحقق من الإكمال ويصدر الشهادة ويرسل التهنئة مرة واحدة
async function finish(env, c, enr) {
  const st = state(c, enr);
  if (!st.complete || enr.status === 'completed') return;
  const up = { status: 'completed', completed_at: new Date().toISOString() };
  // الإصدار التلقائي (الافتراضي)؛ وإن اختارت الإدارة الإصدار اليدوي تُصدر الشهادة من نافذة «إصدار الشهادات»
  if (c.cfg.cert && c.cfg.cauto) { const code = await issueCert(env, enr, c); if (code) up.cert_code = code; }
  await save(env, enr, up);
  const title = (c.info.t || [])[0] || c.id;
  await sendMail(env, { to: enr.email, subject: `مبروك! أتممت كورس «${title}» - مركز الربى`, text: `${enr.name || ''}،\n\nنهنئك على إتمام الكورس المسجل «${title}» واجتياز متطلباته في مركز الربى للتدريب وبناء القدرات.${up.cert_code ? `\n\nصدرت شهادة الإتمام برقم التحقق: ${up.cert_code}\nتجدها في «حسابي» على الموقع، ويمكن عرضها وتنزيلها من:\nhttps://alrubactcb.com/c/${up.cert_code}` : ''}\n\nيسعدنا أن تقيّم الكورس ومدربه من صفحة الكورس أو من «حسابي».` }).catch(() => {});
  await sendMail(env, { subject: `متدرب أتم كورساً مسجلاً - ${enr.name || enr.email}`, text: `أتم ${enr.name || ''} (${enr.email}) الكورس «${title}».${up.cert_code ? `\nرقم الشهادة: ${up.cert_code}` : ''}` }).catch(() => {});
}

export async function onRequest({ request, env, params }) {
  const route = [].concat(params.path || []).join('/');
  const method = request.method, u = new URL(request.url), q = (k) => u.searchParams.get(k);
  const body = async () => { try { return await request.json(); } catch (e) { return {}; } };
  try {
    const sess = await readToken(env, (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
    if (!sess) return json({ ok: false, error: 'auth' }, 401);
    const [m] = (await db(env, `ctcb_members?id=eq.${sess.id}&select=id,email,name,data`)) || [];
    if (!m || m.email !== sess.e) return json({ ok: false, error: 'auth' }, 401);
    const em = m.email.toLowerCase();

    // عرض ملف «للقراءة فقط» داخل الموقع: يُجلب من التخزين في الخادم ويُرسل للمتدرب الملتحق فقط، بلا رابط مباشر
    if (route === 'pdf' && method === 'GET') {
      if (!okId(q('id'))) return json({ ok: false, error: 'invalid' }, 400);
      const c = await loadCourse(env, q('id')); if (!c) return json({ ok: false, error: 'course' }, 404);
      const enr = await getEnroll(env, em, c.id); if (!enr) return json({ ok: false, error: 'enroll' }, 403);
      const k = c.lessons.findIndex((l) => l.id === q('lesson')); if (k < 0) return json({ ok: false, error: 'lesson' }, 404);
      const l = c.lessons[k], s = state(c, enr).les[k];
      if (s.locked) return json({ ok: false, error: 'locked' }, 403);
      if (!l.ro) return json({ ok: false, error: 'lesson' }, 404);
      const rv = l.kind === 'file' || isPdfUrl(l.url);
      if (!rv && pdfAfter(c, l) && !s.viewed && !s.done) return json({ ok: false, error: 'locked' }, 403);
      const src = q('v') === 'alt' ? l.alt || '' : roSrc(l);
      // حماية من جلب عناوين خارجية: تخزين Supabase الخاص بالمشروع أو نطاق الموقع فقط
      const base = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
      if (!/^https:\/\//.test(src) || !((base && src.startsWith(base + '/storage/v1/object/')) || (() => { try { const x = new URL(src), h = (v) => v.replace(/^www\./, ''); return x.protocol === 'https:' && h(x.hostname) === h(u.hostname) && x.pathname.startsWith('/assets/'); } catch (e) { return false; } })())) return json({ ok: false, error: 'file' }, 404);
      // ملف داخل الموقع نفسه (/assets/...) يُقرأ من ملفات الموقع مباشرة
      let r; try { const x = new URL(src); r = env.ASSETS && !src.startsWith(base + '/') ? await env.ASSETS.fetch(new URL(x.pathname, u.origin)) : await fetch(src); } catch (e) { r = { ok: false }; }
      if (!r.ok) return json({ ok: false, error: 'file' }, 404);
      return new Response(r.body, { headers: { 'content-type': 'application/pdf', 'content-disposition': 'inline', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
    }

    // حالة الكورس للمتدرب (أو «غير ملتحق»)
    // التسجيل في الكورس من الحساب: يظهر المتدرب في قائمة «الملتحقون بالكورس» في لوحة التحكم ليُرسل له كود الدخول
    if (route === 'register' && method === 'POST') {
      const b = await body(), id = clean(b.id, 80);
      if (!okId(id)) return json({ ok: false, error: 'invalid' }, 400);
      const c = await loadCourse(env, id); if (!c) return json({ ok: false, error: 'course' }, 404);
      if (await isReg(env, em, c.id)) return json({ ok: true, registered: true, again: true });
      const title = (c.info && c.info.t && c.info.t[0]) || c.id, ph = `${m.cc || ''} ${m.phone || ''}`.trim();
      const message = ['طلب تسجيل في كورس مسجل - مركز الربى', `الكورس: ${title}`, `الاسم: ${m.name || ''}`, `الهاتف: ${ph}`, `البريد: ${em}`, '(سجّل من حسابه في الموقع عبر زر «سجّل الآن» في صفحة الكورس)'].join('\n');
      try { await db(env, 'ctcb_requests', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ kind: 'طلب تسجيل في كورس مسجل', name: m.name || em, phone: ph, email: em, message, meta: { c: c.id, acc: 1 } }) }); }
      catch (e) { return json({ ok: false, error: 'server' }, 500); }
      try { await sendMail(env, { subject: `طلب تسجيل في كورس مسجل - ${m.name || em}`, text: message, replyTo: em }); } catch (e) {}
      return json({ ok: true, registered: true });
    }

    if (route === 'course' && method === 'GET') {
      if (!okId(q('id'))) return json({ ok: false, error: 'invalid' }, 400);
      const c = await loadCourse(env, q('id')); if (!c) return json({ ok: false, error: 'course' }, 404);
      let enr; try { enr = await getEnroll(env, em, c.id); } catch (e) { return json({ ok: false, error: 'nolms' }, 503); }
      if (!enr) { const reg = await isReg(env, em, c.id); return json({ ok: true, enrolled: false, lms: c.cfg.on, registered: reg }); }
      await finish(env, c, enr);
      return json({ ok: true, enrolled: true, course: view(c, enr) });
    }

    // الالتحاق بالكورس بكود الدخول (مرة واحدة؛ بعدها يفتح بالحساب دون كود)
    if (route === 'enroll' && method === 'POST') {
      const b = await body(), id = clean(b.id, 80), code = clean(b.code, 40).toUpperCase().replace(/\s+/g, '');
      if (!okId(id)) return json({ ok: false, error: 'invalid' }, 400);
      const c = await loadCourse(env, id); if (!c) return json({ ok: false, error: 'course' }, 404);
      let enr; try { enr = await getEnroll(env, em, id); } catch (e) { return json({ ok: false, error: 'nolms' }, 503); }
      if (!enr) {
        if (!/^[A-Z0-9-]{4,40}$/.test(code)) return json({ ok: false, error: 'code' }, 403);
        await new Promise((r) => setTimeout(r, 400));
        const [cc] = (await db(env, `ctcb_course_codes?code=eq.${enc(code)}&course_id=eq.${enc(id)}&select=*`)) || [];
        if (!cc) return json({ ok: false, error: 'code' }, 403);
        if (cc.locked) return json({ ok: false, error: 'codelocked' }, 403);
        await db(env, `ctcb_course_codes?code=eq.${enc(code)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ uses: (cc.uses || 0) + 1, last_used: new Date().toISOString() }) });
        try { await db(env, 'ctcb_enrollments', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ member_id: m.id, email: em, name: m.name, course_id: id, code, progress: {} }) }); } catch (e) { /* ملتحق مسبقاً */ }
        enr = await getEnroll(env, em, id);
        if (!enr) return json({ ok: false, error: 'codelocked' }, 403);
      }
      return json({ ok: true, course: view(c, enr) });
    }

    // تحميل الكورس للدرس: يعني الدرس «شوهد»، والدرس بلا اختبار يكتمل بالضغط على «أنهيت المحاضرة»
    if (route === 'done' && method === 'POST') {
      const b = await body(); const c = await loadCourse(env, clean(b.id, 80)); if (!c) return json({ ok: false, error: 'course' }, 404);
      const enr = await getEnroll(env, em, c.id); if (!enr) return json({ ok: false, error: 'enroll' }, 403);
      const k = c.lessons.findIndex((l) => l.id === b.lesson); if (k < 0) return json({ ok: false, error: 'lesson' }, 404);
      const st = state(c, enr); if (st.les[k].locked) return json({ ok: false, error: 'locked' }, 403);
      const P = enr.progress || {}; P.L = P.L || {}; P.L[b.lesson] = { ...(P.L[b.lesson] || {}), v: 1, vat: P.L[b.lesson]?.vat || new Date().toISOString() };
      await save(env, enr, { progress: P }); await finish(env, c, enr);
      return json({ ok: true, course: view(c, enr) });
    }

    // بدء اختبار محاضرة أو الاختبار النهائي: أسئلة عشوائية بلا إجابات
    if (route === 'quiz' && method === 'GET') {
      const c = await loadCourse(env, clean(q('id'), 80)); if (!c || !c.cfg.on) return json({ ok: false, error: 'course' }, 404);
      const enr = await getEnroll(env, em, c.id); if (!enr) return json({ ok: false, error: 'enroll' }, 403);
      const st = state(c, enr), key = q('lesson') === 'F' ? 'F' : q('lesson');
      let bank, n, left;
      if (key === 'F') { if (!st.fin.on) return json({ ok: false, error: 'noquiz' }, 404); if (!st.fin.open) return json({ ok: false, error: 'locked' }, 403); if (st.fin.done) return json({ ok: false, error: 'passed' }, 409); bank = c.cfg.q; n = st.fin.n; left = st.fin.left; }
      else { const k = c.lessons.findIndex((l) => l.id === key); if (k < 0 || !st.les[k].q) return json({ ok: false, error: 'noquiz' }, 404); if (st.les[k].locked) return json({ ok: false, error: 'locked' }, 403); if (st.les[k].done) return json({ ok: false, error: 'passed' }, 409); bank = c.lessons[k].quiz; n = st.les[k].nq; left = st.les[k].left; }
      if (left === 0) return json({ ok: false, error: 'tries' }, 429);
      const pick = shuffle(bank).slice(0, n);
      const P = enr.progress || {}; P.pend = P.pend || {}; P.pend[key] = { ids: pick.map((x) => x.id), at: Date.now() };
      await save(env, enr, { progress: P });
      return json({ ok: true, key, pass: key === 'F' ? c.cfg.fpass : c.cfg.pass, left, qs: pick.map((x) => ({ id: x.id, type: x.type, t: x.t, o: x.o })) });
    }

    // تصحيح الاختبار على الخادم
    if (route === 'quiz' && method === 'POST') {
      const b = await body(); const c = await loadCourse(env, clean(b.id, 80)); if (!c || !c.cfg.on) return json({ ok: false, error: 'course' }, 404);
      const enr = await getEnroll(env, em, c.id); if (!enr) return json({ ok: false, error: 'enroll' }, 403);
      const key = b.lesson === 'F' ? 'F' : String(b.lesson || ''), P = enr.progress || {}, pend = P.pend && P.pend[key];
      if (!pend || !Array.isArray(pend.ids)) return json({ ok: false, error: 'expired' }, 409);
      const st = state(c, enr);
      let bank, pass, s, maxT;
      if (key === 'F') { if (!st.fin.on || !st.fin.open || st.fin.done) return json({ ok: false, error: 'locked' }, 403); bank = c.cfg.q; pass = c.cfg.fpass; maxT = c.cfg.ftries; s = P.F || {}; }
      else { const k = c.lessons.findIndex((l) => l.id === key); if (k < 0 || st.les[k].locked || st.les[k].done || !st.les[k].q) return json({ ok: false, error: 'locked' }, 403); bank = c.lessons[k].quiz; pass = c.cfg.pass; maxT = c.cfg.tries; P.L = P.L || {}; s = P.L[key] || {}; }
      if (maxT && (s.n || 0) >= maxT) return json({ ok: false, error: 'tries' }, 429);
      const A = b.answers && typeof b.answers === 'object' ? b.answers : {};
      let right = 0; const res = {};
      for (const id of pend.ids) {
        const qq = bank.find((x) => x.id === id); if (!qq) { res[id] = false; continue; }
        const a = A[id]; let ok;
        if (qq.type === 'ms') { const g = [...new Set((Array.isArray(a) ? a : []).map(Number))].sort(); ok = g.length === qq.a.length && g.every((v, i) => v === qq.a[i]); }
        else ok = Number(a) === qq.a && a !== null && a !== '' && a !== undefined;
        res[id] = ok; if (ok) right++;
      }
      const score = Math.round((right / pend.ids.length) * 100), passed = score >= pass;
      const ns = { ...s, n: (s.n || 0) + 1, b: Math.max(s.b ?? 0, score), last: score, at: new Date().toISOString(), v: 1, ...(passed ? { p: 1 } : {}) };
      if (key === 'F') P.F = ns; else P.L[key] = ns;
      delete P.pend[key];
      await save(env, enr, { progress: P }); await finish(env, c, enr);
      const lft = maxT ? Math.max(0, maxT - ns.n) : null;
      // التفسيرات تُعرض بعد النجاح أو بعد استنفاد المحاولات فقط، حتى لا تكشف الإجابات قبل إعادة المحاولة
      const exp = passed || lft === 0 ? Object.fromEntries(pend.ids.map((id) => { const qq = bank.find((x) => x.id === id); return [id, qq && qq.x ? qq.x : null]; }).filter((e) => e[1])) : null;
      return json({ ok: true, score, passed, right, total: pend.ids.length, pass, res, ...(exp ? { exp } : {}), left: lft, course: view(c, enr) });
    }

    // كورساتي المسجلة (للحساب)
    if (route === 'my' && method === 'GET') {
      let enr; try { enr = (await db(env, `ctcb_enrollments?email=eq.${enc(em)}&select=*&order=created_at.desc`)) || []; } catch (e) { return json({ ok: true, items: [], nolms: true }); }
      const out = [];
      for (const e of enr) { const c = await loadCourse(env, e.course_id, false); if (!c) continue; const st = state(c, e); out.push({ id: c.id, t: c.info.t || [c.id, c.id], tr: c.info.tr || '', img: c.info.img || '', p: c.info.p, pct: st.pct, complete: e.status === 'completed', cert: e.cert_code || null, enrolled: e.created_at, done: e.completed_at, n: c.lessons.length }); }
      return json({ ok: true, items: out });
    }

    // تقييم دورة أو مدرب: نجوم 1–5 وتعليق، مرة واحدة لكل حساب، وفق ما التحق به فعلياً
    if (route === 'rate' && method === 'POST') {
      const b = await body(), kind = b.kind === 'trainer' ? 'trainer' : 'course', target = clean(b.target, 120), stars = parseInt(b.stars, 10), comment = clean(b.comment, 1200);
      if (!target || !(stars >= 1 && stars <= 5)) return json({ ok: false, error: 'invalid' }, 400);
      const [req, certs] = await Promise.all([
        db(env, `ctcb_requests?email=ilike.${enc(em)}&select=kind,status,message,meta`).catch(() => db(env, `ctcb_requests?email=ilike.${enc(em)}&select=kind,status,message`).catch(() => [])),
        db(env, `ctcb_certs?email=ilike.${enc(em)}&select=code,program,note`).catch(() => []),
      ]);
      const el = await eligibility(env, m, new URL(request.url).origin, { req: req || [], certs: certs || [] });
      let title = '', ctx = '';
      if (kind === 'course') { const x = el.courses.find((y) => y.k === target); if (!x) return json({ ok: false, error: 'notenrolled' }, 403); if (!x.done) return json({ ok: false, error: 'notdone' }, 403); title = x.t[0]; }
      else { if (!el.trainers.includes(target)) return json({ ok: false, error: 'notenrolled' }, 403); const x = el.courses.find((y) => y.tr.includes(target)); ctx = x ? x.t[0] : ''; title = target; }
      if (b.ctx && kind === 'trainer') { const x = el.courses.find((y) => y.k === b.ctx && y.tr.includes(target)); if (x) ctx = x.t[0]; }
      try {
        const [ex] = (await db(env, `ctcb_ratings?email=eq.${enc(em)}&kind=eq.${kind}&target=eq.${enc(target)}&select=id`)) || [];
        if (ex) return json({ ok: false, error: 'dup' }, 409);
        await db(env, 'ctcb_ratings', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ member_id: m.id, email: em, name: m.name, kind, target, title: clean(title, 200), ctx: clean(ctx, 200), stars, comment }) });
      } catch (e) { return json({ ok: false, error: String(e.message).includes('409') ? 'dup' : 'nolms' }, String(e.message).includes('409') ? 409 : 503); }
      return json({ ok: true });
    }
  } catch (e) { return json({ ok: false, error: 'server', detail: String((e && e.message) || e).slice(0, 160) }, 500); }
  return json({ ok: false, error: 'not found' }, 404);
}
