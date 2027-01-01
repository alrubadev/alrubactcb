// واجهة الطالب في البوابة التعليمية: الدخول، والمقررات والمحاضرات، والاختبارات، والدرجات والحضور والشهادات والإشعارات.
// كل طلب بعد الدخول يتحقق من جلسة الطالب على الخادم، ولا يرى الطالب إلا بياناته ومقرراته التي سُجّل فيها.
import { json, db, clean } from '../../_lib.js';
import {
  uuid, eduSet, publicSet, normUno, cleanStudent, stuPub, student, stuToken, courseById, enrolled, eligible, lecOpen,
  examWindow, buildOrder, qsForStudent, finalize, gradeAttempt, examTotal, showScore, showAnswers, markAtt, summary, notifFor,
  sendOtp, checkOtp, maskMail, saveFile, fileUrl, certUrl, autoEnroll, gates, courseGates,
} from '../../_edu.js';

const enc = encodeURIComponent;
const ok = (o = {}) => json({ ok: true, ...o });
const bad = (detail, code = 400, error = 'invalid') => json({ ok: false, error, detail }, code);
const rows = async (env, path) => (await db(env, path)) || [];
const inList = (ids) => `in.(${ids.join(',')})`;
const nowISO = () => new Date().toISOString();

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const route = [].concat(params.path || []).join('/'), m = request.method, u = new URL(request.url), q = (k) => u.searchParams.get(k);
  if (!env.SUPABASE_URL) return bad('البوابة غير مهيأة بعد.', 503, 'setup');
  let B = null; const body = async () => { if (B) return B; try { B = await request.json(); } catch (e) { B = {}; } return B; };
  try {
    const set = await eduSet(env);
    if (route === 'config' && m === 'GET') return ok({ set: publicSet(set) });

    // ===== الدخول =====
    if (route === 'login' && m === 'POST') {
      const b = await body(); const uno = normUno(b.uno); if (!uno) return bad('اكتب رقمك الجامعي.');
      const [s] = await rows(env, `ctcb_edu_students?uno=eq.${enc(uno)}&select=*`);
      if (!s) return bad('هذا الرقم الجامعي غير مسجّل في البوابة. تأكد منه أو راجع إدارة الكلية.', 404, 'nouser');
      if (!s.active) return bad('حسابك غير مفعّل بعد. سيُفعَّل بعد مراجعة الإدارة.', 403, 'inactive');
      const wantOtp = b.mode === 'otp' || !set.login.direct;
      if (!wantOtp) {
        if (!set.login.direct) return bad('الدخول المباشر غير متاح حالياً.', 403, 'mode');
        await db(env, `ctcb_edu_students?id=eq.${s.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_login: nowISO() }) });
        return ok({ token: await stuToken(env, s), me: stuPub(s) });
      }
      if (!set.login.otp) return bad('الدخول برمز التحقق غير متاح حالياً.', 403, 'mode');
      if (!s.email) return bad('لا يوجد بريد إلكتروني مسجّل في حسابك لإرسال رمز التحقق. راجع إدارة الكلية لإضافته.', 400, 'noemail');
      const r = await sendOtp(env, s, set);
      if (!r.ok) return bad('أُرسل رمز قبل لحظات. انتظر دقيقة ثم اطلب رمزاً جديداً.', 429, 'wait');
      return ok({ otp: true, to: maskMail(s.email) });
    }
    if (route === 'otp' && m === 'POST') {
      const b = await body(); const uno = normUno(b.uno);
      const [s] = await rows(env, `ctcb_edu_students?uno=eq.${enc(uno)}&select=*`);
      if (!s || !s.active) return bad('تعذّر الدخول.', 403, 'inactive');
      const r = await checkOtp(env, uno, b.code);
      if (r !== 'ok') return bad(r === 'bad' ? 'الرمز غير صحيح.' : r === 'tries' ? 'محاولات خاطئة كثيرة. اطلب رمزاً جديداً.' : 'انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 400, r);
      await db(env, `ctcb_edu_students?id=eq.${s.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_login: nowISO() }) });
      return ok({ token: await stuToken(env, s), me: stuPub(s) });
    }
    if (route === 'register' && m === 'POST') {
      if (set.reg === 'off') return bad('التسجيل الذاتي غير متاح حالياً.', 403, 'off');
      const b = await body(); const s = cleanStudent(b);
      if (!s.uno || !s.name || s.name.split(/\s+/).length < 4) return bad('اكتب رقمك الجامعي واسمك الرباعي كاملاً.');
      if (!s.phone) return bad('رقم الهاتف مطلوب.');
      const [ex] = await rows(env, `ctcb_edu_students?uno=eq.${enc(s.uno)}&select=*`);
      if (set.reg === 'list') { // الرقم يجب أن يكون في قوائم الكلية المرفوعة مسبقاً، ويُكمل الطالب بياناته فقط
        if (!ex) return bad('رقمك الجامعي غير موجود في قوائم الكلية. راجع الإدارة.', 404, 'nouser');
        if (ex.meta && ex.meta.claimed) return bad('هذا الرقم سُجّل من قبل. ادخل بالرقم الجامعي مباشرة.', 409, 'dup');
        const p = { phone: s.phone, wa: s.wa || ex.wa, email: s.email || ex.email, meta: { ...(ex.meta || {}), claimed: nowISO() } };
        if (set.regActive) p.active = true;
        await db(env, `ctcb_edu_students?id=eq.${ex.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(p) });
        return ok({ active: !!(set.regActive || ex.active) });
      }
      if (ex) return bad('هذا الرقم الجامعي مسجّل مسبقاً.', 409, 'dup');
      await db(env, 'ctcb_edu_students', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...s, active: !!set.regActive, meta: { self: nowISO() } }) });
      return ok({ active: !!set.regActive });
    }

    // ===== ما بعد الدخول =====
    const s = await student(env, request);
    if (!s) return bad('انتهت الجلسة، سجّل الدخول من جديد.', 401, 'auth');
    const myEnroll = await rows(env, `ctcb_edu_enroll?student_id=eq.${s.id}&select=course_id,created_at`);
    const myIds = myEnroll.map((e) => e.course_id);
    if (['me', 'courses', 'course'].includes(route)) await autoEnroll(env, s, myIds).catch(() => {});
    const myCourses = async (sel = '*') => (myIds.length ? (await rows(env, `ctcb_edu_courses?id=${inList(myIds)}&select=${sel}`)).filter((c) => c.published) : []);
    const mustCourse = async (id) => { if (!uuid(id) || !myIds.includes(id)) return null; const c = await courseById(env, id); return c && c.published ? c : null; };

    if (route === 'me' && m === 'GET') {
      const C = await myCourses();
      const X = myIds.length ? (await rows(env, `ctcb_edu_exams?course_id=${inList(myIds)}&published=eq.true&select=id,course_id,title,cfg,lecture_id`)) : [];
      const A = X.length ? await rows(env, `ctcb_edu_attempts?student_id=eq.${s.id}&exam_id=${inList(X.map((x) => x.id))}&select=exam_id,status,n`) : [];
      const AT = myIds.length ? await rows(env, `ctcb_edu_att?student_id=eq.${s.id}&select=course_id,lecture_id,status`) : [];
      const N = await rows(env, 'ctcb_edu_notifs?select=id,target,title,body,created_at&order=created_at.desc&limit=200');
      const read = new Set((s.meta && s.meta.read) || []);
      const notifs = N.filter((n) => notifFor(n, s, myIds) && new Date(n.created_at) >= new Date(s.created_at || 0) - 30 * 864e5);
      let open = 0, pres = 0;
      for (const c of C) for (const l of c.lectures.filter((x) => lecOpen(x))) { open++; if (AT.some((a) => a.course_id === c.id && a.lecture_id === l.id && a.status === 'p')) pres++; }
      const due = X.filter((x) => examWindow(x) !== 'closed' && C.some((c) => c.id === x.course_id)).map((x) => { const mine = A.filter((a) => a.exam_id === x.id); const left = x.cfg.tries ? x.cfg.tries - mine.length : 99; return { id: x.id, course: x.course_id, t: x.title, start: x.cfg.start, end: x.cfg.end, win: examWindow(x), done: mine.length > 0, left: Math.max(0, left) }; }).filter((x) => !x.done || x.left > 0);
      const certs = await rows(env, `ctcb_edu_certs?student_id=eq.${s.id}&select=code`);
      return ok({ me: stuPub(s), set: publicSet(set), courses: C.map((c) => ({ id: c.id, name: c.name, code: c.code, teacher: c.teacher, term: c.term, lectures: c.lectures.filter((l) => lecOpen(l)).length, done: AT.filter((a) => a.course_id === c.id && a.status === 'p').length })), due, att: { open, pres, pct: open ? Math.round((pres / open) * 1000) / 10 : null }, unread: notifs.filter((n) => !read.has(n.id)).length, certs: certs.length });
    }
    if (route === 'courses' && m === 'GET') {
      const C = await myCourses();
      const AT = myIds.length ? await rows(env, `ctcb_edu_att?student_id=eq.${s.id}&select=course_id,lecture_id,status`) : [];
      return ok({ items: C.map((c) => ({ id: c.id, name: c.name, code: c.code, descr: c.descr, teacher: c.teacher, term: c.term, year: c.year, dept: c.dept, lectures: c.lectures.filter((l) => lecOpen(l)).length, done: AT.filter((a) => a.course_id === c.id && a.status === 'p').length })) });
    }
    if (route === 'enroll' && m === 'POST') {
      const b = await body(); const code = clean(b.code, 20).toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (code.length < 4) return bad('اكتب كود المقرر كما وصلك.');
      const [c] = await rows(env, `ctcb_edu_courses?enroll_code=eq.${enc(code)}&select=*`);
      if (!c || !c.code_on || !c.published) return bad('الكود غير صحيح أو أن التسجيل بالكود مغلق لهذا المقرر.', 404, 'nocode');
      if (myIds.includes(c.id)) return ok({ id: c.id, name: c.name, already: true });
      if (!eligible(c, s)) return bad('هذا المقرر غير مخصص لفرقتك أو قسمك أو فرعك. راجع الأستاذ أو الإدارة.', 403, 'elig');
      await db(env, 'ctcb_edu_enroll', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ course_id: c.id, student_id: s.id, via: 'code' }) });
      return ok({ id: c.id, name: c.name });
    }
    if (route === 'course' && m === 'GET') {
      const c = await mustCourse(q('id')); if (!c) return bad('المقرر غير متاح لك.', 404, 'not found');
      const AT = await rows(env, `ctcb_edu_att?course_id=eq.${c.id}&student_id=eq.${s.id}&select=lecture_id,status,at,prog`);
      const X = await rows(env, `ctcb_edu_exams?course_id=eq.${c.id}&published=eq.true&select=id,title,lecture_id,cfg,questions,published`);
      const A = X.length ? await rows(env, `ctcb_edu_attempts?student_id=eq.${s.id}&exam_id=${inList(X.map((x) => x.id))}&select=*`) : [];
      for (const a of A) if (a.status === 'open') await finalize(env, X.find((x) => x.id === a.exam_id), a).catch(() => {});
      const SB = await rows(env, `ctcb_edu_subs?course_id=eq.${c.id}&student_id=eq.${s.id}&select=lecture_id,body,file,mark,fb,created_at`);
      const now = Date.now();
      const G = gates(c, X, A);
      const exams = X.map((x) => { const mine = A.filter((a) => a.exam_id === x.id); const best = mine.filter((a) => a.status === 'graded').reduce((b, a) => (b === null || +a.score > +b.score ? a : b), null);
        return { id: x.id, title: x.title, lecture_id: x.lecture_id, win: examWindow(x, now), start: x.cfg.start, end: x.cfg.end, time: x.cfg.time, tries: x.cfg.tries, used: mine.length, open: mine.some((a) => a.status === 'open'), nq: x.cfg.n && x.cfg.n < x.questions.length ? x.cfg.n : x.questions.length, pass: x.cfg.pass,
          score: best && showScore(x) ? +best.score : null, out: best ? examTotal(x, best).out : x.cfg.total || null, pending: mine.some((a) => a.status === 'pending'), lock: G.exam[x.id] || null }; });
      const lectures = c.lectures.map((l, i) => {
        if (!lecOpen(l, now)) return { id: l.id, i, t: l.t, locked: true, from: l.from && l.pub ? l.from : '' };
        if (G.lec[l.id]) return { id: l.id, i, t: l.t, locked: true, seq: G.lec[l.id] };
        const a = AT.find((x) => x.lecture_id === l.id), sb = SB.find((x) => x.lecture_id === l.id);
        return { id: l.id, i, t: l.t, d: l.d, video: l.video, files: l.files.map((f, j) => ({ j, n: f.n, k: f.k, dl: f.dl, sz: f.sz, ext: !!f.u })), links: l.links, quiz: l.quiz, assign: l.assign.on ? { t: l.assign.t, due: l.assign.due, max: l.assign.max, file: l.assign.file, sub: sb || null } : null, att: l.att, status: a ? a.status : null, at: a ? a.at : null };
      });
      return ok({ course: { id: c.id, name: c.name, code: c.code, descr: c.descr, teacher: c.teacher, term: c.term, year: c.year, dept: c.dept, major: c.major, seq: G.on }, lectures, exams });
    }
    if (route === 'prog' && m === 'POST') { // تسجيل التقدّم والحضور في المحاضرة
      const b = await body(); const c = await mustCourse(b.course); if (!c) return bad('المقرر غير متاح لك.', 404, 'not found');
      const l = c.lectures.find((x) => x.id === b.lecture); if (!l || !lecOpen(l)) return bad('المحاضرة غير متاحة.', 404, 'not found');
      if ((await courseGates(env, c, s.id)).lec[l.id]) return bad('هذه المحاضرة مقفلة حتى تجتاز اختبار المحاضرة السابقة.', 403, 'seq');
      const ev = String(b.ev || '');
      if (ev === 'open') { const r = await markAtt(env, c.id, l.id, s.id, l.att === 'open' ? 'p' : 'i', null, 'open'); return ok({ status: r.status }); }
      if (ev === 'video') { const pct = Math.min(100, Math.max(0, +b.pct || 0)); const done = pct >= 90; const r = await markAtt(env, c.id, l.id, s.id, l.att === 'video' && done ? 'p' : (l.att === 'open' ? 'p' : 'i'), null, done ? 'video' : null, { vp: pct }); return ok({ status: r.status }); }
      if (ev === 'code') {
        if (l.att !== 'code' || !l.attCode) return bad('هذه المحاضرة لا تستخدم رمز حضور.');
        if (clean(b.code, 20).toUpperCase() !== l.attCode) return bad('رمز الحضور غير صحيح.', 400, 'bad');
        const r = await markAtt(env, c.id, l.id, s.id, 'p', null, 'code'); return ok({ status: r.status });
      }
      return bad('حدث غير معروف.');
    }
    if (route === 'file' && m === 'GET') { // رابط مؤقت لملف محاضرة بعد التحقق من التسجيل في المقرر
      const c = await mustCourse(q('c')); if (!c) return bad('المقرر غير متاح لك.', 404, 'not found');
      const l = c.lectures.find((x) => x.id === q('l')); if (!l || !lecOpen(l)) return bad('المحاضرة غير متاحة.', 404, 'not found');
      if ((await courseGates(env, c, s.id)).lec[l.id]) return bad('هذه المحاضرة مقفلة حتى تجتاز اختبار المحاضرة السابقة.', 403, 'seq');
      const f = l.files[parseInt(q('f'), 10)]; if (!f) return bad('الملف غير موجود.', 404, 'not found');
      if (f.u) return ok({ url: f.u, ext: true });
      const dl = q('dl') === '1'; if (dl && !f.dl) return bad('تنزيل هذا الملف غير متاح، يمكنك عرضه فقط.', 403, 'nodl');
      const url = await fileUrl(env, f.p, dl ? (f.n || 'file') + '.' + f.p.split('.').pop() : null);
      return url ? ok({ url, k: f.k, dl: f.dl }) : bad('تعذّر فتح الملف.', 404, 'not found');
    }
    if (route === 'sub' && m === 'POST') { // تسليم واجب (نص و/أو ملف)
      const fd = await request.formData(); const c = await mustCourse(String(fd.get('course') || '')); if (!c) return bad('المقرر غير متاح لك.', 404, 'not found');
      const l = c.lectures.find((x) => x.id === String(fd.get('lecture') || '')); if (!l || !lecOpen(l) || !l.assign.on) return bad('لا يوجد واجب لهذه المحاضرة.', 404, 'not found');
      if ((await courseGates(env, c, s.id)).lec[l.id]) return bad('هذه المحاضرة مقفلة حتى تجتاز اختبار المحاضرة السابقة.', 403, 'seq');
      if (l.assign.due && Date.now() > new Date(l.assign.due).getTime()) return bad('انتهى موعد تسليم هذا الواجب.', 403, 'late');
      const [old] = await rows(env, `ctcb_edu_subs?course_id=eq.${c.id}&lecture_id=eq.${enc(l.id)}&student_id=eq.${s.id}&select=*`);
      if (old && old.mark !== null && old.mark !== undefined) return bad('صُحّح واجبك، ولا يمكن تعديل التسليم.', 403, 'graded');
      const text = clean(fd.get('body'), 6000); let file = old ? old.file : null;
      const f = fd.get('file');
      if (f && typeof f !== 'string' && f.size) { if (!l.assign.file) return bad('هذا الواجب لا يقبل رفع ملفات.'); const r = await saveFile(env, f, `subs/${c.id}`, 15); if (!r.ok) return bad(r.detail || 'تعذّر رفع الملف.'); file = r.p; }
      if (!text && !file) return bad('اكتب إجابتك أو أرفق ملفاً.');
      const row = { body: text, file, created_at: nowISO() };
      if (old) await db(env, `ctcb_edu_subs?id=eq.${old.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      else await db(env, 'ctcb_edu_subs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ course_id: c.id, lecture_id: l.id, student_id: s.id, ...row }) });
      return ok();
    }
    if (route === 'subfile' && m === 'GET') { // الطالب يفتح ملف واجبه هو فقط
      const c = await mustCourse(q('c')); if (!c) return bad('المقرر غير متاح لك.', 404, 'not found');
      const [x] = await rows(env, `ctcb_edu_subs?course_id=eq.${c.id}&lecture_id=eq.${enc(q('l') || '')}&student_id=eq.${s.id}&select=file`);
      if (!x || !x.file) return bad('لا يوجد ملف.', 404, 'not found');
      const url = await fileUrl(env, x.file); return url ? ok({ url }) : bad('تعذّر فتح الملف.', 404, 'not found');
    }

    // ===== الاختبارات =====
    const examLock = async (ex) => { const c = await courseById(env, ex.course_id); return c ? (await courseGates(env, c, s.id)).exam[ex.id] || null : null; };
    const getExam = async (id) => { if (!uuid(id)) return null; const [x] = await rows(env, `ctcb_edu_exams?id=eq.${id}&published=eq.true&select=*`); return x && myIds.includes(x.course_id) ? x : null; };
    if (route === 'exam' && m === 'GET') {
      const ex = await getExam(q('id')); if (!ex) return bad('الاختبار غير متاح لك.', 404, 'not found');
      const A = await rows(env, `ctcb_edu_attempts?exam_id=eq.${ex.id}&student_id=eq.${s.id}&select=*&order=created_at.asc`);
      for (const a of A) if (a.status === 'open') await finalize(env, ex, a);
      const [c] = await rows(env, `ctcb_edu_courses?id=eq.${ex.course_id}&select=name`);
      const sa = showAnswers(ex), sc = showScore(ex), lock = await examLock(ex);
      return ok({ exam: { id: ex.id, title: ex.title, course: ex.course_id, cname: c && c.name, desc: ex.cfg.desc, time: ex.cfg.time, start: ex.cfg.start, end: ex.cfg.end, tries: ex.cfg.tries, pass: ex.cfg.pass, nq: ex.cfg.n && ex.cfg.n < ex.questions.length ? ex.cfg.n : ex.questions.length, total: ex.cfg.total, win: examWindow(ex), show: ex.cfg.show, lock },
        attempts: A.map((a) => { const t = examTotal(ex, a); const g = a.status !== 'open' && sa ? gradeAttempt(ex, a) : null;
          return { id: a.id, n: a.n, status: a.status, started_at: a.started_at, submitted_at: a.submitted_at, deadline: a.deadline, score: a.status === 'graded' && sc ? +a.score : null, out: t.out,
            review: g ? qsForStudent(ex, a, true).map((x) => ({ ...x, mine: (a.answers || {})[x.id] ?? null, got: g.per[x.id] })) : null }; }) });
    }
    if (route === 'exam/start' && m === 'POST') {
      const b = await body(); const ex = await getExam(b.exam); if (!ex) return bad('الاختبار غير متاح لك.', 404, 'not found');
      const A = await rows(env, `ctcb_edu_attempts?exam_id=eq.${ex.id}&student_id=eq.${s.id}&select=*&order=created_at.asc`);
      for (const a of A) if (a.status === 'open') await finalize(env, ex, a);
      const cur = A.find((a) => a.status === 'open');
      if (!cur) {
        const lk = await examLock(ex); if (lk) return bad(lk.fin ? 'يُفتح الاختبار الشامل بعد اجتياز اختبارات جميع المحاضرات.' : 'هذا الاختبار مقفل حتى تجتاز اختبار المحاضرة السابقة.', 403, 'seq');
        const w = examWindow(ex); if (w !== 'open') return bad(w === 'soon' ? 'لم يبدأ الاختبار بعد.' : 'انتهى وقت الاختبار.', 403, w);
        if (ex.cfg.tries && A.length >= ex.cfg.tries) return bad('استنفدت عدد المحاولات المسموح بها.', 403, 'tries');
        if (!ex.questions.length) return bad('الاختبار بلا أسئلة بعد.', 403, 'empty');
      }
      let at = cur;
      if (!at) {
        const end = ex.cfg.end ? new Date(ex.cfg.end).getTime() : Infinity, lim = ex.cfg.time ? Date.now() + ex.cfg.time * 60e3 : Infinity;
        const dl = Math.min(end, lim);
        [at] = await db(env, 'ctcb_edu_attempts', { method: 'POST', body: JSON.stringify({ exam_id: ex.id, student_id: s.id, n: A.length + 1, qorder: buildOrder(ex), answers: {}, deadline: Number.isFinite(dl) ? new Date(dl).toISOString() : null, status: 'open' }) });
      }
      return ok({ attempt: { id: at.id, n: at.n, deadline: at.deadline, started_at: at.started_at, answers: at.answers || {}, now: nowISO() }, exam: { id: ex.id, title: ex.title, time: ex.cfg.time }, qs: qsForStudent(ex, at, false) });
    }
    if ((route === 'exam/save' || route === 'exam/submit') && m === 'POST') {
      const b = await body(); if (!uuid(b.attempt)) return bad('معرّف غير صالح.');
      const [at] = await rows(env, `ctcb_edu_attempts?id=eq.${b.attempt}&student_id=eq.${s.id}&select=*`); if (!at) return bad('المحاولة غير موجودة.', 404, 'not found');
      const ex = await getExam(at.exam_id); if (!ex) return bad('الاختبار غير متاح.', 404, 'not found');
      if (at.status !== 'open') return ok({ closed: true, status: at.status });
      const late = at.deadline && Date.now() > new Date(at.deadline).getTime() + 30000;
      if (!late && b.answers && typeof b.answers === 'object') {
        const allowed = new Set((at.qorder || []).map((o) => o.id)), ans = { ...(at.answers || {}) };
        for (const [k, v] of Object.entries(b.answers)) { if (!allowed.has(k)) continue; ans[k] = Array.isArray(v) ? v.slice(0, 12).map((x) => parseInt(x, 10)).filter(Number.isFinite) : typeof v === 'number' ? v : clean(v, 8000); }
        at.answers = ans;
        await db(env, `ctcb_edu_attempts?id=eq.${at.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ answers: ans }) });
      }
      if (route === 'exam/submit' || late) { await finalize(env, ex, at, true); return ok({ closed: true, status: at.status, score: at.status === 'graded' && showScore(ex) ? +at.score : null, out: examTotal(ex, at).out, late: !!late }); }
      return ok({ saved: nowISO() });
    }

    // ===== درجاتي، الحضور، الشهادات، الإشعارات =====
    if (route === 'grades' && m === 'GET') {
      const C = await myCourses(); if (!C.length) return ok({ items: [] });
      const X = await rows(env, `ctcb_edu_exams?course_id=${inList(C.map((c) => c.id))}&published=eq.true&select=*`);
      const A = X.length ? await rows(env, `ctcb_edu_attempts?student_id=eq.${s.id}&exam_id=${inList(X.map((x) => x.id))}&select=*`) : [];
      for (const a of A) if (a.status === 'open') await finalize(env, X.find((x) => x.id === a.exam_id), a).catch(() => {});
      const SB = await rows(env, `ctcb_edu_subs?student_id=eq.${s.id}&select=course_id,lecture_id,mark`);
      const MK = await rows(env, `ctcb_edu_marks?student_id=eq.${s.id}&select=*`);
      return ok({ items: C.map((c) => { const sm = summary(c, X.filter((x) => x.course_id === c.id), A, SB.filter((x) => x.course_id === c.id), MK.find((x) => x.course_id === c.id), set);
        if (!sm.approved) { sm.final = null; sm.result = sm.pct === null ? null : sm.result; } // الدرجة النهائية لا تظهر قبل اعتمادها
        return { id: c.id, name: c.name, code: c.code, ...sm }; }) });
    }
    if (route === 'att' && m === 'GET') {
      const C = await myCourses(); const AT = myIds.length ? await rows(env, `ctcb_edu_att?student_id=eq.${s.id}&select=course_id,lecture_id,status,at`) : [];
      return ok({ items: C.map((c) => { const open = c.lectures.filter((l) => lecOpen(l)); const L = open.map((l) => { const a = AT.find((x) => x.course_id === c.id && x.lecture_id === l.id); return { id: l.id, t: l.t, status: a ? a.status : 'a', at: a && a.status === 'p' ? a.at : null }; });
        const p = L.filter((x) => x.status === 'p').length; return { id: c.id, name: c.name, total: L.length, pres: p, pct: L.length ? Math.round((p / L.length) * 1000) / 10 : null, lectures: L }; }) });
    }
    if (route === 'certs' && m === 'GET') {
      const L = await rows(env, `ctcb_edu_certs?student_id=eq.${s.id}&select=code,title,issuer,issued&order=created_at.desc`);
      return ok({ items: L.map((x) => ({ ...x, url: certUrl(x.code) })) });
    }
    if (route === 'notifs') {
      if (m === 'GET') {
        const N = await rows(env, 'ctcb_edu_notifs?select=id,target,title,body,created_at&order=created_at.desc&limit=200');
        const read = new Set((s.meta && s.meta.read) || []);
        return ok({ items: N.filter((n) => notifFor(n, s, myIds)).map((n) => ({ id: n.id, title: n.title, body: n.body, created_at: n.created_at, read: read.has(n.id) })) });
      }
      if (m === 'POST') {
        const b = await body(); const ids = (Array.isArray(b.ids) ? b.ids : []).filter(uuid);
        const read = [...new Set([...(((s.meta && s.meta.read) || [])), ...ids])].slice(-400);
        await db(env, `ctcb_edu_students?id=eq.${s.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ meta: { ...(s.meta || {}), read } }) });
        return ok();
      }
    }
    return bad('غير موجود.', 404, 'not found');
  } catch (e) {
    return json({ ok: false, error: 'server', detail: String(e.message || e).slice(0, 200) }, 500);
  }
}
