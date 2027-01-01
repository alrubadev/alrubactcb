// البوابة التعليمية (LMS) لطلاب كلية العلوم الهندسية: أدوات مشتركة بين واجهة الطالب (api/edu) ولوحة التحكم (api/admin/edu/*)
import { json, db, clean, sendMail, signToken, readToken, uploadPrivate, signedUrl, cleanMeta, audit, hmac } from './_lib.js';

const enc = encodeURIComponent;
export const uuid = (v) => /^[0-9a-f-]{36}$/.test(String(v || ''));
export const rid = (n = 8, A = 'abcdefghijkmnpqrstuvwxyz23456789') => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => A[x % A.length]).join('');
const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const iso = (v) => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toISOString(); };
const nowISO = () => new Date().toISOString();
const SITE = 'https://alrubactcb.com';

// ---------- الإعدادات (تُحفظ في ctcb_content بالمفتاح EDU، ولا تُعرض في الموقع العام) ----------
export const EDU_DEF = {
  uni: ['', ''], col: ['كلية العلوم الهندسية', 'Faculty of Engineering Sciences'],
  login: { direct: true, otp: false }, reg: 'off', regActive: false,
  depts: [], majors: [], years: ['الفرقة الأولى', 'الفرقة الثانية', 'الفرقة الثالثة', 'الفرقة الرابعة', 'الفرقة الخامسة'], terms: ['الفصل الأول', 'الفصل الثاني'],
  issuer: 'مركز الربى للتدريب وبناء القدرات', pass: 50, welcome: ['', ''],
};
export async function eduSet(env) {
  let s = {};
  try { const [r] = (await db(env, 'ctcb_content?key=eq.EDU&select=data')) || []; s = (r && r.data) || {}; } catch (e) { s = {}; }
  return { ...EDU_DEF, ...s, login: { ...EDU_DEF.login, ...(s.login || {}) } };
}
const P2 = (v, n = 200) => { const a = Array.isArray(v) ? v : [v, '']; const x = clean(a[0], n), y = clean(a[1], n); return [x, y]; };
const list = (v, n = 80) => [...new Set((Array.isArray(v) ? v : String(v || '').split(/\n|,/)).map((x) => clean(x, n)).filter(Boolean))].slice(0, 200);
export function cleanSet(b) {
  return {
    uni: P2(b.uni), col: P2(b.col), login: { direct: !!(b.login && b.login.direct), otp: !!(b.login && b.login.otp) },
    reg: ['off', 'list', 'open'].includes(b.reg) ? b.reg : 'off', regActive: !!b.regActive,
    depts: list(b.depts), majors: list(b.majors), years: list(b.years), terms: list(b.terms),
    issuer: clean(b.issuer, 160) || EDU_DEF.issuer, pass: num(b.pass, 50, 1, 100), welcome: P2(b.welcome, 600),
  };
}
export const publicSet = (s) => ({ uni: s.uni, col: s.col, login: s.login, reg: s.reg, depts: s.depts, majors: s.majors, years: s.years, welcome: s.welcome });

// ---------- الطلاب ----------
export const normUno = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s\u200f\u200e]/g, '').toUpperCase().replace(/[^A-Z0-9\-\/]/g, '').slice(0, 30);
const normPh = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '').slice(0, 18);
const normBranch = (v) => { const s = String(v ?? '').trim().toLowerCase(); return ['f', 'female', 'طالبات', 'طالبة', 'بنات', 'إناث', 'اناث', 'أنثى', 'انثى'].includes(s) ? 'f' : 'm'; };
export function cleanStudent(b) {
  const r = { uno: normUno(b.uno), name: clean(b.name, 160), phone: normPh(b.phone), wa: normPh(b.wa), email: clean(b.email, 160).toLowerCase(), year: clean(b.year, 80), major: clean(b.major, 120), dept: clean(b.dept, 120), branch: normBranch(b.branch) };
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) r.email = '';
  return r;
}
export const stuPub = (s) => ({ id: s.id, uno: s.uno, name: s.name, phone: s.phone, wa: s.wa, email: s.email, year: s.year, major: s.major, dept: s.dept, branch: s.branch });

export async function student(env, request) {
  const sess = await readToken(env, (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!sess || sess.t !== 'edu' || !uuid(sess.sid)) return null;
  try { const [s] = (await db(env, `ctcb_edu_students?id=eq.${sess.sid}&select=*`)) || []; return s && s.active && s.uno === sess.u ? s : null; } catch (e) { return null; }
}
export const stuToken = (env, s) => signToken(env, { t: 'edu', sid: s.id, u: s.uno, exp: Date.now() + 14 * 864e5 });

// ---------- المقررات والمحاضرات ----------
export function ytId(v) {
  const s = String(v || '').trim(); if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/); return m ? m[1] : '';
}
const ATT = ['open', 'video', 'quiz', 'code', 'manual'];
function cleanLecture(l, i) {
  l = l && typeof l === 'object' ? l : {};
  const id = /^[a-z0-9]{4,12}$/.test(l.id || '') ? l.id : rid(6);
  const files = (Array.isArray(l.files) ? l.files : []).slice(0, 30).map((f) => {
    const p = String(f.p || ''), u = String(f.u || '');
    return { n: clean(f.n, 160) || 'ملف', p: /^edu\/[a-z0-9\/._-]{6,160}$/.test(p) ? p : '', u: /^https:\/\/[^\s"'<>]{6,600}$/.test(u) ? u : '', k: ['pdf', 'ppt', 'doc', 'xls', 'img', 'zip', 'other'].includes(f.k) ? f.k : 'other', dl: f.dl !== false, sz: num(f.sz, 0, 0, 1e10) };
  }).filter((f) => f.p || f.u);
  const links = (Array.isArray(l.links) ? l.links : []).slice(0, 30).map((x) => ({ n: clean(x.n, 160), u: String(x.u || '').trim().slice(0, 600) })).filter((x) => /^https?:\/\/\S+$/.test(x.u));
  const a = l.assign && typeof l.assign === 'object' ? l.assign : {};
  return {
    id, t: clean(l.t, 200) || `المحاضرة ${i + 1}`, d: clean(l.d, 3000), video: ytId(l.video), files, links,
    quiz: uuid(l.quiz) ? l.quiz : '', assign: { on: !!a.on, t: clean(a.t, 3000), due: iso(a.due), max: num(a.max, 10, 0, 1000), file: a.file !== false },
    att: ATT.includes(l.att) ? l.att : 'open', attCode: clean(l.attCode, 20).toUpperCase(), pub: l.pub !== false, from: iso(l.from),
  };
}
export function cleanCourse(b) {
  const L = (Array.isArray(b.lectures) ? b.lectures : []).slice(0, 200).map(cleanLecture);
  const ids = new Set(); for (const l of L) { while (ids.has(l.id)) l.id = rid(6); ids.add(l.id); }
  return {
    code: clean(b.code, 40), name: clean(b.name, 200), descr: clean(b.descr, 4000), dept: clean(b.dept, 120), major: clean(b.major, 120), year: clean(b.year, 80), term: clean(b.term, 80), teacher: clean(b.teacher, 160),
    branch: ['m', 'f'].includes(b.branch) ? b.branch : 'all', code_on: !!b.code_on, published: b.published !== false, lectures: L,
    settings: { pass: num(b.settings && b.settings.pass, 50, 1, 100), elig: !!(b.settings && b.settings.elig), certAuto: !!(b.settings && b.settings.certAuto), auto: !!(b.settings && b.settings.auto), seq: !!(b.settings && b.settings.seq) },
  };
}
export const lecOpen = (l, now = Date.now()) => l.pub && (!l.from || new Date(l.from).getTime() <= now);
export async function courseById(env, id) { if (!uuid(id)) return null; const [c] = (await db(env, `ctcb_edu_courses?id=eq.${id}&select=*`)) || []; return c || null; }
export async function enrolled(env, sid, cid) { return ((await db(env, `ctcb_edu_enroll?course_id=eq.${cid}&student_id=eq.${sid}&select=id`)) || []).length > 0; }
// هل يستحق الطالب التسجيل بالكود؟ (عند تفعيل «التحقق من الاستحقاق»: يطابق الفرع والفرقة والقسم والتخصص إن حُددت في المقرر)
export function eligible(c, s) {
  if (c.branch !== 'all' && c.branch !== s.branch) return false;
  if (!(c.settings && c.settings.elig)) return true;
  for (const k of ['year', 'dept', 'major']) if (c[k] && s[k] && c[k] !== s[k]) return false;
  return true;
}

// التسجيل التلقائي: مقرر مفعّل فيه «التسجيل التلقائي» يُفتح لكل طالب في القائمة تطابق فرقته وقسمه (وتخصصه إن حُدد) بيانات المقرر
const normK = (v) => String(v || '').trim().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
export function autoMatch(c, s) {
  if (!(c.settings && c.settings.auto) || !c.published || !c.year || !c.dept) return false;
  if (c.branch !== 'all' && c.branch !== s.branch) return false;
  if (normK(c.year) !== normK(s.year) || normK(c.dept) !== normK(s.dept)) return false;
  return !c.major || normK(c.major) === normK(s.major);
}
export async function autoEnroll(env, s, have) {
  const C = ((await db(env, 'ctcb_edu_courses?select=id,dept,year,major,branch,published,settings').catch(() => [])) || []).filter((c) => !have.includes(c.id) && autoMatch(c, s));
  for (const c of C) { try { await db(env, 'ctcb_edu_enroll', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ course_id: c.id, student_id: s.id, via: 'auto' }) }); have.push(c.id); } catch (e) { /* مسجّل للتو */ } }
  return have;
}
// التسلسل: مع تفعيل settings.seq لا تُفتح المحاضرة إلا بعد اجتياز اختبار المحاضرة السابقة بدرجة نجاحه، ولا يُفتح الاختبار الشامل إلا بعد اجتياز كل اختبارات المحاضرات
export function gates(c, exams, attempts) {
  const lec = {}, exam = {};
  if (!(c.settings && c.settings.seq)) return { lec, exam, on: false };
  const passed = (ex) => attempts.some((a) => a.exam_id === ex.id && a.status === 'graded' && (() => { const t = examTotal(ex, a); return t.out > 0 && (+a.score / t.out) * 100 >= (+ex.cfg.pass || 0); })());
  let ok = true, prev = null;
  for (const l of c.lectures) {
    if (!lecOpen(l)) continue;
    if (!ok) lec[l.id] = prev;
    const qs = exams.filter((x) => x.published && x.lecture_id === l.id);
    for (const x of qs) if (!ok) exam[x.id] = prev;
    if (ok && qs.length && !qs.some(passed)) { ok = false; prev = { t: l.t, pass: qs[0].cfg.pass || 0 }; }
  }
  for (const x of exams.filter((e) => e.published && !e.lecture_id)) if (!ok) exam[x.id] = { ...prev, fin: true };
  return { lec, exam, on: true };
}
export async function courseGates(env, c, sid) {
  if (!(c.settings && c.settings.seq)) return { lec: {}, exam: {}, on: false };
  const X = (await db(env, `ctcb_edu_exams?course_id=eq.${c.id}&published=eq.true&select=id,lecture_id,cfg,questions,published`)) || [];
  const A = X.length ? (await db(env, `ctcb_edu_attempts?student_id=eq.${sid}&exam_id=in.(${X.map((x) => x.id).join(',')})&status=eq.graded&select=exam_id,status,score,qorder`)) || [] : [];
  return gates(c, X, A);
}

// ---------- الاختبارات ----------
const QT = ['mc', 'tf', 'ms', 'short', 'essay'];
export function cleanQ(q) {
  if (!q || typeof q !== 'object') return null;
  const type = QT.includes(q.type) ? q.type : 'mc';
  const t = clean(q.t, 2000); if (!t) return null;
  const id = /^[a-z0-9]{4,12}$/.test(q.id || '') ? q.id : rid(6), pts = num(q.pts, 1, 0, 1000);
  if (type === 'essay') return { id, type, t, pts };
  if (type === 'short') return { id, type, t, pts, a: list(q.a, 200).slice(0, 20) };
  const o = type === 'tf' ? ['صح', 'خطأ'] : (Array.isArray(q.o) ? q.o : []).slice(0, 10).map((x) => clean(x, 500)).filter(Boolean);
  if (o.length < 2) return null;
  if (type === 'ms') { const a = [...new Set((Array.isArray(q.a) ? q.a : [q.a]).map((x) => parseInt(x, 10)).filter((x) => x >= 0 && x < o.length))].sort((x, y) => x - y); if (!a.length) return null; return { id, type, t, pts, o, a }; }
  const a = parseInt(q.a, 10); if (!(a >= 0 && a < o.length)) return null;
  return { id, type, t, pts, o, a };
}
export function cleanExamDoc(b) {
  const qs = (Array.isArray(b.questions) ? b.questions : []).slice(0, 300).map(cleanQ).filter(Boolean);
  const ids = new Set(); for (const q of qs) { while (ids.has(q.id)) q.id = rid(6); ids.add(q.id); }
  const c = b.cfg || {};
  return {
    title: clean(b.title, 200), lecture_id: /^[a-z0-9]{4,12}$/.test(b.lecture_id || '') ? b.lecture_id : null, published: !!b.published, questions: qs,
    cfg: { n: num(c.n, 0, 0, 300), total: num(c.total, 0, 0, 1000), time: num(c.time, 0, 0, 600), start: iso(c.start), end: iso(c.end), tries: num(c.tries, 1, 0, 50), pass: num(c.pass, 50, 0, 100),
      shq: !!c.shq, sho: !!c.sho, show: ['none', 'score', 'full'].includes(c.show) ? c.show : 'score', released: !!c.released, desc: clean(c.desc, 2000) },
  };
}
const maxOf = (qs) => qs.reduce((a, q) => a + (+q.pts || 0), 0);
// الأسئلة التي ظهرت في هذه المحاولة بترتيبها (مع ترتيب الخيارات إن خُلطت)
const attemptQs = (ex, at) => { const M = new Map(ex.questions.map((q) => [q.id, q])); return (at.qorder || []).map((o) => ({ q: M.get(o.id), o })).filter((x) => x.q); };
export function examTotal(ex, at) { const raw = maxOf(attemptQs(ex, at).map((x) => x.q)); return { raw, out: ex.cfg.total || raw }; }
const normTxt = (s) => String(s || '').trim().toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
export function gradeAttempt(ex, at) {
  let auto = 0, pend = false; const per = {};
  for (const { q } of attemptQs(ex, at)) {
    const ans = (at.answers || {})[q.id]; let p = null;
    if (q.type === 'mc' || q.type === 'tf') p = parseInt(ans, 10) === q.a ? q.pts : 0;
    else if (q.type === 'ms') { const A = [...new Set((Array.isArray(ans) ? ans : []).map((x) => parseInt(x, 10)))].sort((x, y) => x - y); p = A.length === q.a.length && A.every((x, i) => x === q.a[i]) ? q.pts : 0; }
    else if (q.type === 'short' && q.a && q.a.length) p = q.a.some((x) => normTxt(x) === normTxt(ans)) ? q.pts : 0;
    if (p === null) { const m = (at.manual || {})[q.id]; if (m === undefined || m === null || m === '') pend = true; else p = num(m, 0, 0, q.pts); }
    else if ((at.manual || {})[q.id] !== undefined && (at.manual || {})[q.id] !== null && (at.manual || {})[q.id] !== '') p = num(at.manual[q.id], p, 0, q.pts); // تعديل يدوي لدرجة سؤال موضوعي
    per[q.id] = p; if (p !== null) auto += p;
  }
  const { raw, out } = examTotal(ex, at);
  const score = raw ? Math.round((auto / raw) * out * 100) / 100 : 0;
  return { per, raw: auto, score, out, status: pend ? 'pending' : 'graded' };
}
export const examWindow = (ex, now = Date.now()) => {
  if (ex.cfg.start && new Date(ex.cfg.start).getTime() > now) return 'soon';
  if (ex.cfg.end && new Date(ex.cfg.end).getTime() < now) return 'closed';
  return 'open';
};
export const showScore = (ex) => ex.cfg.show !== 'none' || ex.cfg.released;
export const showAnswers = (ex) => ex.cfg.show === 'full' && (ex.cfg.released || !ex.cfg.end || new Date(ex.cfg.end).getTime() < Date.now());
function shuffle(a) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; }
export function buildOrder(ex) {
  let qs = ex.questions.slice(); if (ex.cfg.shq) qs = shuffle(qs);
  if (ex.cfg.n && ex.cfg.n < qs.length) qs = (ex.cfg.shq ? qs : shuffle(qs)).slice(0, ex.cfg.n);
  return qs.map((q) => ({ id: q.id, ...(ex.cfg.sho && q.o && q.type !== 'tf' ? { p: shuffle(q.o.map((_, i) => i)) } : {}) }));
}
// الأسئلة كما تُرسل للطالب: بلا إجابات صحيحة
export function qsForStudent(ex, at, withKey) {
  return attemptQs(ex, at).map(({ q, o }) => {
    const idx = o.p || (q.o ? q.o.map((_, i) => i) : null);
    const r = { id: q.id, type: q.type, t: q.t, pts: q.pts };
    if (idx) r.o = idx.map((i) => ({ i, t: q.o[i] }));
    if (withKey) { if (q.type === 'short') r.key = q.a || []; else if ('a' in q) r.key = q.a; }
    return r;
  });
}
// إغلاق المحاولة المنتهي وقتها تلقائياً وتصحيحها
export async function finalize(env, ex, at, force) {
  if (at.status !== 'open') return at;
  const late = at.deadline && Date.now() > new Date(at.deadline).getTime() + 30000;
  if (!force && !late) return at;
  const g = gradeAttempt(ex, at);
  const patch = { status: g.status, auto: g.raw, score: g.score, submitted_at: late && at.deadline ? at.deadline : nowISO() };
  await db(env, `ctcb_edu_attempts?id=eq.${at.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
  Object.assign(at, patch);
  // الحضور المرتبط باجتياز اختبار المحاضرة
  if (g.status === 'graded' && ex.lecture_id) {
    const c = await courseById(env, ex.course_id); const l = c && c.lectures.find((x) => x.id === ex.lecture_id);
    if (l && l.att === 'quiz' && g.out && (g.score / g.out) * 100 >= ex.cfg.pass) await markAtt(env, c.id, l.id, at.student_id, 'p', null, 'quiz');
  }
  return at;
}

// ---------- الحضور ----------
export async function markAtt(env, cid, lid, sid, status, by, ev, prog) {
  const [row] = (await db(env, `ctcb_edu_att?course_id=eq.${cid}&lecture_id=eq.${enc(lid)}&student_id=eq.${sid}&select=*`)) || [];
  if (row) {
    if (!by && row.status === 'p' && status !== 'p') { if (prog) await db(env, `ctcb_edu_att?id=eq.${row.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ prog: { ...(row.prog || {}), ...prog } }) }); return row; }
    if (!by && row.by && row.status === 'a' && status !== 'p') return row; // غياب سجّله الأستاذ يدوياً لا يغيّره فتح المحاضرة
    const patch = { status, prog: { ...(row.prog || {}), ...(prog || {}), ...(ev ? { [ev]: nowISO() } : {}) } };
    if (status === 'p' && row.status !== 'p') patch.at = nowISO();
    if (by !== undefined) patch.by = by;
    await db(env, `ctcb_edu_att?id=eq.${row.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
    return { ...row, ...patch };
  }
  const ins = { course_id: cid, lecture_id: lid, student_id: sid, status, prog: { ...(prog || {}), ...(ev ? { [ev]: nowISO() } : {}) }, at: status === 'p' ? nowISO() : null, by: by || null };
  try { await db(env, 'ctcb_edu_att', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(ins) }); } catch (e) { /* سباق: سُجّل للتو */ }
  return ins;
}

// ---------- الملخص الدراسي (الدرجات) لطالب في مقرر ----------
export function summary(c, exams, attempts, subs, mark, set) {
  const now = Date.now(); let got = 0, max = 0; const items = [];
  for (const ex of exams.filter((e) => e.published)) {
    const mine = attempts.filter((a) => a.exam_id === ex.id && a.status !== 'open');
    const graded = mine.filter((a) => a.status === 'graded');
    const best = graded.reduce((b, a) => (b === null || +a.score > +b.score ? a : b), null);
    const out = ex.cfg.total || maxOf(ex.questions.slice(0, ex.cfg.n || 9999)) || 0;
    const closed = !!ex.cfg.end && new Date(ex.cfg.end).getTime() < now;
    const vis = showScore(ex);
    items.push({ k: 'exam', id: ex.id, t: ex.title, out, score: best && vis ? +best.score : null, pending: !best && mine.some((a) => a.status === 'pending'), missing: !mine.length && closed, hidden: !!best && !vis });
    if (best && vis) { got += +best.score; max += out; } else if (!mine.length && closed) max += out;
  }
  for (const l of c.lectures.filter((x) => x.assign && x.assign.on && x.assign.max)) {
    const s = subs.find((x) => x.lecture_id === l.id);
    const closed = !!l.assign.due && new Date(l.assign.due).getTime() < now;
    items.push({ k: 'assign', id: l.id, t: l.t, out: l.assign.max, score: s && s.mark !== null && s.mark !== undefined ? +s.mark : null, submitted: !!s, missing: !s && closed });
    if (s && s.mark !== null && s.mark !== undefined) { got += +s.mark; max += l.assign.max; } else if (!s && closed) max += l.assign.max;
  }
  const pct = max ? Math.round((got / max) * 1000) / 10 : null;
  const pass = (c.settings && c.settings.pass) || set.pass || 50;
  const fin = mark && mark.final !== null && mark.final !== undefined ? +mark.final : null;
  const base = fin !== null ? fin : pct;
  return { items, got: Math.round(got * 100) / 100, max, pct, final: fin, approved: !!(mark && mark.approved), note: (mark && mark.note) || '', pass, result: base === null ? null : base >= pass ? 'pass' : 'fail' };
}

// ---------- الشهادات ----------
export async function issueEduCert(env, s, c, title, set, by) {
  const y = new Date().getFullYear();
  const rows = (await db(env, `ctcb_certs?code=like.ARC-EDU-${y}-*&select=code`).catch(() => [])) || [];
  let mx = 0; for (const r of rows) { const m = /^ARC-EDU-\d{4}-(\d+)$/.exec(r.code || ''); if (m) mx = Math.max(mx, +m[1]); }
  const col = [set.col[0], set.uni[0]].filter(Boolean).join(' – ');
  const meta = cleanMeta({ k: 'cr', ct: 'cr', ti: 'شهادة إنجاز', ld: 'قد أتمّ بنجاح متطلبات', desc: `الرقم الجامعي: ${s.uno}${col ? ' · ' + col : ''}`, tn: (c && c.teacher) || '', org: col, place: set.issuer });
  const program = clean(title || (c && c.name) || 'مقرر دراسي', 200);
  for (let k = 1; k <= 6; k++) {
    const code = `ARC-EDU-${y}-${String(mx + k).padStart(4, '0')}`;
    try {
      await db(env, 'ctcb_certs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code, name: s.name, program, duration: (c && [c.year, c.term].filter(Boolean).join(' – ')) || '', issued: new Date().toISOString().slice(0, 10), email: s.email || null, note: `شهادة إنجاز من البوابة التعليمية (${s.uno})\n@@${JSON.stringify(meta)}` }) });
    } catch (e) { continue; }
    await db(env, 'ctcb_edu_certs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code, student_id: s.id, course_id: c ? c.id : null, title: program, issuer: set.issuer }) });
    return code;
  }
  return null;
}
export const certUrl = (code) => `${SITE}/certificate/${enc(code)}`;

// ---------- الإشعارات ----------
export function notifFor(n, s, myCourses) {
  const t = n.target || {};
  if (t.all) return true;
  if (t.branch) return t.branch === s.branch && (!t.year || t.year === s.year);
  if (t.year) return t.year === s.year;
  if (t.dept) return t.dept === s.dept;
  if (t.major) return t.major === s.major;
  if (t.course) return myCourses.includes(t.course);
  if (t.student) return t.student === s.id;
  return false;
}

// ---------- رمز التحقق بالبريد ----------
export async function sendOtp(env, s, set) {
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const exp = new Date(Date.now() + 10 * 60e3).toISOString();
  const [old] = (await db(env, `ctcb_edu_otp?uno=eq.${enc(s.uno)}&select=*`)) || [];
  if (old && Date.now() - new Date(old.sent_at).getTime() < 55e3) return { ok: false, error: 'wait' };
  const row = { uno: s.uno, code: await hashCode(env, s.uno, code), exp, tries: 0, sent_at: nowISO() };
  if (old) await db(env, `ctcb_edu_otp?uno=eq.${enc(s.uno)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
  else await db(env, 'ctcb_edu_otp', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
  const col = set.col[0] || 'البوابة التعليمية';
  await sendMail(env, { to: s.email, subject: `رمز الدخول إلى البوابة التعليمية: ${code}`, html: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.8;color:#14211f"><p>مرحباً ${clean(s.name, 80)}،</p><p>رمز الدخول إلى البوابة التعليمية (${col}) هو:</p><p style="font-size:30px;letter-spacing:6px;font-weight:bold;color:#16362d;margin:10px 0">${code}</p><p>صالح لمدة 10 دقائق. إن لم تطلب الدخول فتجاهل هذه الرسالة.</p><p style="color:#4d5d5b;font-size:13px">مركز الربى للتدريب وبناء القدرات</p></div>`, text: `رمز الدخول إلى البوابة التعليمية: ${code} (صالح 10 دقائق)` }).catch(() => null);
  return { ok: true };
}
const hashCode = (env, uno, code) => hmac(env, `edu-otp|${uno}|${code}`);
export async function checkOtp(env, uno, code) {
  const [o] = (await db(env, `ctcb_edu_otp?uno=eq.${enc(uno)}&select=*`)) || [];
  if (!o || new Date(o.exp).getTime() < Date.now()) return 'expired';
  if (o.tries >= 5) return 'tries';
  if (o.code !== (await hashCode(env, uno, String(code || '').replace(/\D/g, '')))) { await db(env, `ctcb_edu_otp?uno=eq.${enc(uno)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ tries: o.tries + 1 }) }); return 'bad'; }
  await db(env, `ctcb_edu_otp?uno=eq.${enc(uno)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  return 'ok';
}
export const maskMail = (e) => { const [u, d] = String(e || '').split('@'); return u && d ? `${u.slice(0, 2)}${'•'.repeat(Math.max(2, u.length - 2))}@${d}` : ''; };

// ---------- الملفات ----------
const FT = { 'application/pdf': ['pdf', 'pdf'], 'application/vnd.ms-powerpoint': ['ppt', 'ppt'], 'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['pptx', 'ppt'], 'application/msword': ['doc', 'doc'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx', 'doc'], 'application/vnd.ms-excel': ['xls', 'xls'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx', 'xls'], 'image/jpeg': ['jpg', 'img'], 'image/png': ['png', 'img'], 'image/webp': ['webp', 'img'], 'application/zip': ['zip', 'zip'], 'application/x-zip-compressed': ['zip', 'zip'], 'text/plain': ['txt', 'other'] };
const EXT = { pdf: 'application/pdf', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', zip: 'application/zip', txt: 'text/plain' };
export async function saveFile(env, f, folder, maxMB) {
  if (!f || typeof f === 'string') return { ok: false, error: 'file' };
  let type = f.type; if (!FT[type]) { const e = String(f.name || '').split('.').pop().toLowerCase(); type = EXT[e] || type; }
  if (!FT[type]) return { ok: false, error: 'type', detail: 'نوع الملف غير مسموح. المسموح: PDF وPowerPoint وWord وExcel والصور وZIP.' };
  if (f.size > maxMB * 1024 * 1024) return { ok: false, error: 'size', detail: `حجم الملف أكبر من ${maxMB} ميغابايت.` };
  const [ext, k] = FT[type];
  const path = `edu/${folder}/${Date.now().toString(36)}-${rid(8)}.${ext}`;
  await uploadPrivate(env, path, await f.arrayBuffer(), type);
  return { ok: true, p: path, k, sz: f.size, n: clean(String(f.name || '').replace(/\.[a-z0-9]+$/i, ''), 160) };
}
export const fileUrl = (env, p, name) => signedUrl(env, p, 900, name || undefined);

// ---------- لوحة التحكم: /api/admin/edu/* ----------
const ok = (o = {}) => json({ ok: true, ...o });
const bad = (detail, code = 400, error = 'invalid') => json({ ok: false, error, detail }, code);
const rows = async (env, path) => (await db(env, path)) || [];
const inList = (ids) => `in.(${ids.join(',')})`;

export async function eduAdmin(ctx, admin, route, body) {
  const { request, env } = ctx, m = request.method, u = new URL(request.url), q = (k) => u.searchParams.get(k);
  const r = route.slice(4); // بعد «edu/»
  const set = await eduSet(env);
  const log = (action, target, detail) => audit(env, admin, action, target, detail, request);

  if (r === 'settings') {
    if (m === 'GET') return ok({ set });
    const s = cleanSet(await body());
    const ex = (await rows(env, 'ctcb_content?key=eq.EDU&select=key')).length;
    if (ex) await db(env, 'ctcb_content?key=eq.EDU', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: s, updated_at: nowISO() }) });
    else await db(env, 'ctcb_content', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: 'EDU', data: s }) });
    return ok({ set: { ...EDU_DEF, ...s } });
  }

  // ===== الطلاب =====
  if (r === 'students') {
    if (m === 'GET') {
      const L = await rows(env, 'ctcb_edu_students?select=*&order=created_at.desc&limit=20000');
      return ok({ items: L.map((s) => ({ ...stuPub(s), active: s.active, created_at: s.created_at, last_login: s.last_login, pend: !!(s.meta && s.meta.self) })) });
    }
    const b = await body();
    if (m === 'POST') {
      const s = cleanStudent(b); if (!s.uno || !s.name) return bad('الرقم الجامعي والاسم مطلوبان.');
      const dup = await rows(env, `ctcb_edu_students?uno=eq.${enc(s.uno)}&select=id`);
      if (uuid(b.id)) {
        if (dup.length && dup[0].id !== b.id) return bad('هذا الرقم الجامعي مسجّل لطالب آخر.', 409, 'dup');
        await db(env, `ctcb_edu_students?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(s) });
        return ok({ id: b.id });
      }
      if (dup.length) return bad('هذا الرقم الجامعي مسجّل مسبقاً.', 409, 'dup');
      const [x] = await db(env, 'ctcb_edu_students', { method: 'POST', body: JSON.stringify({ ...s, active: !!b.active, meta: {} }) });
      return ok({ id: x && x.id });
    }
    if (m === 'PATCH') { // تفعيل أو إيقاف مجموعة
      const ids = (Array.isArray(b.ids) ? b.ids : []).filter(uuid).slice(0, 5000); if (!ids.length) return bad('لم يُحدَّد أي طالب.');
      for (let i = 0; i < ids.length; i += 150) await db(env, `ctcb_edu_students?id=${inList(ids.slice(i, i + 150))}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ active: !!b.active }) });
      return ok({ n: ids.length });
    }
    if (m === 'DELETE') {
      const ids = (Array.isArray(b.ids) ? b.ids : []).filter(uuid).slice(0, 5000); if (!ids.length) return bad('لم يُحدَّد أي طالب.');
      for (let i = 0; i < ids.length; i += 150) await db(env, `ctcb_edu_students?id=${inList(ids.slice(i, i + 150))}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      await log('edu delete students', String(ids.length), { n: ids.length });
      return ok({ n: ids.length });
    }
  }
  if (r === 'students/import' && m === 'POST') {
    const b = await body(); const L = (Array.isArray(b.rows) ? b.rows : []).slice(0, 10000).map(cleanStudent);
    const exist = new Map((await rows(env, 'ctcb_edu_students?select=id,uno&limit=50000')).map((x) => [x.uno, x.id]));
    const add = [], upd = [], skip = []; const seen = new Set();
    for (const s of L) {
      if (!s.uno || !s.name || seen.has(s.uno)) { skip.push(s.uno || '—'); continue; } seen.add(s.uno);
      if (exist.has(s.uno)) { if (b.update) upd.push([exist.get(s.uno), s]); else skip.push(s.uno); }
      else add.push({ ...s, active: !!b.active, meta: {} });
    }
    for (let i = 0; i < add.length; i += 200) await db(env, 'ctcb_edu_students', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(add.slice(i, i + 200)) });
    for (const [id, s] of upd) { const p = {}; for (const k of Object.keys(s)) if (s[k]) p[k] = s[k]; await db(env, `ctcb_edu_students?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(p) }); }
    await log('edu import students', String(add.length), { add: add.length, upd: upd.length, skip: skip.length });
    return ok({ add: add.length, upd: upd.length, skip: skip.length, skipped: skip.slice(0, 50) });
  }

  // ===== المقررات =====
  if (r === 'courses') {
    if (m === 'GET') {
      const C = await rows(env, 'ctcb_edu_courses?select=*&order=created_at.desc');
      const E = await rows(env, 'ctcb_edu_enroll?select=course_id&limit=100000');
      const cnt = {}; for (const e of E) cnt[e.course_id] = (cnt[e.course_id] || 0) + 1;
      return ok({ items: C.map((c) => ({ ...c, n: cnt[c.id] || 0 })) });
    }
    const b = await body();
    if (m === 'POST') {
      const c = cleanCourse(b); if (!c.name) return bad('اسم المقرر مطلوب.');
      if (uuid(b.id)) {
        const old = await courseById(env, b.id); if (!old) return bad('المقرر غير موجود.', 404, 'not found');
        await db(env, `ctcb_edu_courses?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(c) });
        return ok({ id: b.id, lectures: c.lectures });
      }
      const [x] = await db(env, 'ctcb_edu_courses', { method: 'POST', body: JSON.stringify({ ...c, enroll_code: rid(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789') }) });
      return ok({ id: x && x.id, lectures: c.lectures });
    }
    if (m === 'DELETE') { if (!uuid(b.id)) return bad('معرّف غير صالح.'); await db(env, `ctcb_edu_courses?id=eq.${b.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); await log('edu delete course', b.id, null); return ok(); }
  }
  if (r === 'course' && m === 'GET') {
    const c = await courseById(env, q('id')); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
    const E = await rows(env, `ctcb_edu_enroll?course_id=eq.${c.id}&select=student_id,via,created_at`);
    const X = await rows(env, `ctcb_edu_exams?course_id=eq.${c.id}&select=id,title,lecture_id,published,cfg,questions&order=created_at.asc`);
    return ok({ course: c, enroll: E, exams: X.map((x) => ({ id: x.id, title: x.title, lecture_id: x.lecture_id, published: x.published, cfg: x.cfg, nq: x.questions.length, max: maxOf(x.questions) })) });
  }
  if (r === 'code' && m === 'POST') {
    const b = await body(); const c = await courseById(env, b.course); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
    const p = {}; if (b.regen) p.enroll_code = rid(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'); if (b.code) { const v = clean(b.code, 20).toUpperCase().replace(/[^A-Z0-9-]/g, ''); if (v.length < 4) return bad('الكود قصير جداً.'); p.enroll_code = v; }
    if (b.on !== undefined) p.code_on = !!b.on;
    await db(env, `ctcb_edu_courses?id=eq.${c.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(p) });
    return ok({ enroll_code: p.enroll_code || c.enroll_code, code_on: p.code_on !== undefined ? p.code_on : c.code_on });
  }
  if (r === 'enroll') {
    const b = await body(); const c = await courseById(env, b.course); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter(uuid).slice(0, 5000); if (!ids.length) return bad('لم يُحدَّد أي طالب.');
    if (m === 'POST') {
      const have = new Set((await rows(env, `ctcb_edu_enroll?course_id=eq.${c.id}&select=student_id`)).map((x) => x.student_id));
      const add = ids.filter((x) => !have.has(x)).map((sid) => ({ course_id: c.id, student_id: sid, via: 'admin' }));
      for (let i = 0; i < add.length; i += 200) await db(env, 'ctcb_edu_enroll', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(add.slice(i, i + 200)) });
      return ok({ n: add.length });
    }
    if (m === 'DELETE') { for (let i = 0; i < ids.length; i += 150) await db(env, `ctcb_edu_enroll?course_id=eq.${c.id}&student_id=${inList(ids.slice(i, i + 150))}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return ok({ n: ids.length }); }
  }
  if (r === 'upload' && m === 'POST') {
    const fd = await request.formData(); const cid = String(fd.get('course') || '');
    const res = await saveFile(env, fd.get('file'), uuid(cid) ? cid : 'misc', 50);
    return res.ok ? ok(res) : bad(res.detail || 'تعذّر رفع الملف.', 400, res.error);
  }
  if (r === 'file' && m === 'GET') {
    const p = String(q('p') || ''); if (!/^edu\/[a-z0-9\/._-]{6,200}$/.test(p)) return bad('مسار غير صالح.');
    const url = await fileUrl(env, p); return url ? ok({ url }) : bad('الملف غير موجود.', 404, 'not found');
  }

  // ===== الاختبارات =====
  if (r === 'exam') {
    if (m === 'GET') { if (!uuid(q('id'))) return bad('معرّف غير صالح.'); const [x] = await rows(env, `ctcb_edu_exams?id=eq.${q('id')}&select=*`); return x ? ok({ exam: x }) : bad('غير موجود.', 404, 'not found'); }
    const b = await body();
    if (m === 'POST') {
      const c = await courseById(env, b.course_id); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
      const x = cleanExamDoc(b); if (!x.title) return bad('اسم الاختبار مطلوب.');
      if (x.published && !x.questions.length) return bad('أضف سؤالاً واحداً على الأقل قبل نشر الاختبار.');
      if (uuid(b.id)) { await db(env, `ctcb_edu_exams?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(x) }); return ok({ id: b.id }); }
      const [y] = await db(env, 'ctcb_edu_exams', { method: 'POST', body: JSON.stringify({ ...x, course_id: c.id }) });
      return ok({ id: y && y.id });
    }
    if (m === 'DELETE') { if (!uuid(b.id)) return bad('معرّف غير صالح.'); await db(env, `ctcb_edu_exams?id=eq.${b.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); await log('edu delete exam', b.id, null); return ok(); }
  }
  if (r === 'attempts') {
    if (m === 'GET') {
      if (!uuid(q('exam'))) return bad('معرّف غير صالح.');
      const [ex] = await rows(env, `ctcb_edu_exams?id=eq.${q('exam')}&select=*`); if (!ex) return bad('غير موجود.', 404, 'not found');
      let A = await rows(env, `ctcb_edu_attempts?exam_id=eq.${ex.id}&select=*&order=created_at.asc`);
      for (const a of A) if (a.status === 'open') await finalize(env, ex, a).catch(() => {});
      const S = A.length ? await rows(env, `ctcb_edu_students?id=${inList([...new Set(A.map((a) => a.student_id))])}&select=id,uno,name,branch`) : [];
      const SM = new Map(S.map((s) => [s.id, s]));
      return ok({ exam: ex, items: A.map((a) => ({ ...a, stu: SM.get(a.student_id) || null, qs: qsForStudent(ex, a, true), total: examTotal(ex, a).out })) });
    }
    if (m === 'POST') { // تصحيح يدوي
      const b = await body(); if (!uuid(b.id)) return bad('معرّف غير صالح.');
      const [a] = await rows(env, `ctcb_edu_attempts?id=eq.${b.id}&select=*`); if (!a) return bad('غير موجود.', 404, 'not found');
      const [ex] = await rows(env, `ctcb_edu_exams?id=eq.${a.exam_id}&select=*`);
      if (a.status === 'open') await finalize(env, ex, a, true);
      const man = {}; for (const [k, v] of Object.entries(b.manual || {})) if (/^[a-z0-9]{4,12}$/.test(k) && v !== '' && v !== null && Number.isFinite(+v)) man[k] = +v;
      const at = { ...a, manual: man }; const g = gradeAttempt(ex, at);
      await db(env, `ctcb_edu_attempts?id=eq.${a.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ manual: man, auto: g.raw, score: g.score, status: g.status }) });
      await log('edu grade', a.id, { exam: ex.title, student: a.student_id, old: a.score, score: g.score });
      if (g.status === 'graded' && ex.lecture_id) { const c = await courseById(env, ex.course_id); const l = c && c.lectures.find((x) => x.id === ex.lecture_id); if (l && l.att === 'quiz' && g.out && (g.score / g.out) * 100 >= ex.cfg.pass) await markAtt(env, c.id, l.id, a.student_id, 'p', null, 'quiz'); }
      return ok({ score: g.score, status: g.status });
    }
    if (m === 'DELETE') { const b = await body(); if (!uuid(b.id)) return bad('معرّف غير صالح.'); await db(env, `ctcb_edu_attempts?id=eq.${b.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); await log('edu reset attempt', b.id, null); return ok(); }
  }
  if (r === 'release' && m === 'POST') {
    const b = await body(); if (!uuid(b.exam)) return bad('معرّف غير صالح.');
    const [ex] = await rows(env, `ctcb_edu_exams?id=eq.${b.exam}&select=cfg`); if (!ex) return bad('غير موجود.', 404, 'not found');
    await db(env, `ctcb_edu_exams?id=eq.${b.exam}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ cfg: { ...ex.cfg, released: !!b.on } }) });
    return ok();
  }

  // ===== الحضور =====
  if (r === 'att') {
    if (m === 'GET') {
      const c = await courseById(env, q('course')); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
      const E = await rows(env, `ctcb_edu_enroll?course_id=eq.${c.id}&select=student_id`);
      const S = E.length ? await rows(env, `ctcb_edu_students?id=${inList(E.map((e) => e.student_id))}&select=id,uno,name,branch`) : [];
      const A = await rows(env, `ctcb_edu_att?course_id=eq.${c.id}&select=student_id,lecture_id,status,at,by`);
      return ok({ lectures: c.lectures.map((l) => ({ id: l.id, t: l.t, att: l.att, attCode: l.attCode, open: lecOpen(l) })), students: S.sort((a, b) => a.name.localeCompare(b.name, 'ar')), att: A });
    }
    if (m === 'POST') {
      const b = await body(); const c = await courseById(env, b.course); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
      const L = (Array.isArray(b.items) ? b.items : [b]).slice(0, 2000);
      for (const it of L) {
        if (!uuid(it.student) || !c.lectures.some((l) => l.id === it.lecture) || !['p', 'a', 'i'].includes(it.status)) continue;
        await markAtt(env, c.id, it.lecture, it.student, it.status, admin.email, 'manual');
      }
      await log('edu attendance', c.id, { n: L.length, status: L.length === 1 ? L[0].status : 'bulk', lecture: L.length === 1 ? L[0].lecture : '' });
      return ok({ n: L.length });
    }
  }

  // ===== الواجبات =====
  if (r === 'subs') {
    if (m === 'GET') {
      const c = await courseById(env, q('course')); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
      const L = await rows(env, `ctcb_edu_subs?course_id=eq.${c.id}&select=*&order=created_at.asc`);
      const S = L.length ? await rows(env, `ctcb_edu_students?id=${inList([...new Set(L.map((x) => x.student_id))])}&select=id,uno,name`) : [];
      const SM = new Map(S.map((s) => [s.id, s]));
      return ok({ items: L.map((x) => ({ ...x, stu: SM.get(x.student_id) || null })) });
    }
    if (m === 'POST') {
      const b = await body(); if (!uuid(b.id)) return bad('معرّف غير صالح.');
      const [x] = await rows(env, `ctcb_edu_subs?id=eq.${b.id}&select=*`); if (!x) return bad('غير موجود.', 404, 'not found');
      const mark = b.mark === '' || b.mark === null || b.mark === undefined ? null : num(b.mark, null, 0, 1000);
      await db(env, `ctcb_edu_subs?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ mark, fb: clean(b.fb, 2000) }) });
      await log('edu assignment mark', b.id, { student: x.student_id, old: x.mark, score: mark });
      return ok();
    }
  }

  // ===== الدرجات =====
  if (r === 'marks') {
    const cid = m === 'GET' ? q('course') : (await body()).course;
    const c = await courseById(env, cid); if (!c) return bad('المقرر غير موجود.', 404, 'not found');
    if (m === 'GET') {
      const E = await rows(env, `ctcb_edu_enroll?course_id=eq.${c.id}&select=student_id`);
      const S = E.length ? await rows(env, `ctcb_edu_students?id=${inList(E.map((e) => e.student_id))}&select=id,uno,name,branch,year,dept,major`) : [];
      const X = await rows(env, `ctcb_edu_exams?course_id=eq.${c.id}&select=*`);
      const A = X.length ? await rows(env, `ctcb_edu_attempts?exam_id=${inList(X.map((x) => x.id))}&select=id,exam_id,student_id,status,score`) : [];
      const SB = await rows(env, `ctcb_edu_subs?course_id=eq.${c.id}&select=student_id,lecture_id,mark`);
      const MK = await rows(env, `ctcb_edu_marks?course_id=eq.${c.id}&select=*`);
      const XA = X.map((x) => ({ ...x, cfg: { ...x.cfg, show: 'score', released: true } })); // الإدارة ترى كل الدرجات
      return ok({ course: { id: c.id, name: c.name, pass: (c.settings && c.settings.pass) || set.pass }, items: S.sort((a, b) => a.name.localeCompare(b.name, 'ar')).map((s) => ({ stu: s, sum: summary(c, XA, A.filter((a) => a.student_id === s.id), SB.filter((x) => x.student_id === s.id), MK.find((x) => x.student_id === s.id), set) })) });
    }
    if (m === 'POST') {
      const b = await body(); const L = (Array.isArray(b.items) ? b.items : [b]).slice(0, 5000);
      const MK = await rows(env, `ctcb_edu_marks?course_id=eq.${c.id}&select=*`);
      for (const it of L) {
        if (!uuid(it.student)) continue;
        const ex = MK.find((x) => x.student_id === it.student);
        const p = { updated_at: nowISO() };
        if ('final' in it) p.final = it.final === '' || it.final === null ? null : num(it.final, null, 0, 1000);
        if ('approved' in it) p.approved = !!it.approved;
        if ('note' in it) p.note = clean(it.note, 500);
        if (ex) await db(env, `ctcb_edu_marks?id=eq.${ex.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(p) });
        else await db(env, 'ctcb_edu_marks', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ course_id: c.id, student_id: it.student, ...p }) });
        await log('edu final mark', c.id, { student: it.student, old: ex ? ex.final : null, score: 'final' in p ? p.final : undefined, approved: p.approved });
      }
      return ok({ n: L.length });
    }
  }

  // ===== الشهادات =====
  if (r === 'certs') {
    if (m === 'GET') {
      const L = await rows(env, 'ctcb_edu_certs?select=*&order=created_at.desc&limit=5000');
      const S = L.length ? await rows(env, `ctcb_edu_students?id=${inList([...new Set(L.map((x) => x.student_id))])}&select=id,uno,name`) : [];
      const SM = new Map(S.map((s) => [s.id, s]));
      return ok({ items: L.map((x) => ({ ...x, stu: SM.get(x.student_id) || null, url: certUrl(x.code) })) });
    }
    const b = await body();
    if (m === 'POST') {
      const ids = (Array.isArray(b.ids) ? b.ids : []).filter(uuid).slice(0, 2000); if (!ids.length) return bad('لم يُحدَّد أي طالب.');
      const c = b.course ? await courseById(env, b.course) : null;
      const title = clean(b.title, 200) || (c && c.name); if (!title) return bad('اكتب اسم المقرر أو البرنامج للشهادة.');
      const S = await rows(env, `ctcb_edu_students?id=${inList(ids)}&select=*`);
      const have = c ? new Set((await rows(env, `ctcb_edu_certs?course_id=eq.${c.id}&select=student_id`)).map((x) => x.student_id)) : new Set();
      const out = []; let skip = 0;
      for (const s of S) { if (have.has(s.id) && !b.again) { skip++; continue; } const code = await issueEduCert(env, s, c, title, set, admin.email); if (code) out.push({ code, name: s.name }); }
      await log('edu issue certs', c ? c.id : title, { n: out.length });
      return ok({ issued: out, skip });
    }
    if (m === 'DELETE') {
      const code = clean(b.code, 40); if (!/^ARC-EDU-\d{4}-\d+$/.test(code)) return bad('رقم غير صالح.');
      await db(env, `ctcb_edu_certs?code=eq.${enc(code)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      await db(env, `ctcb_certs?code=eq.${enc(code)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      await log('edu revoke cert', code, null); return ok();
    }
  }

  // ===== الإشعارات =====
  if (r === 'notifs') {
    if (m === 'GET') return ok({ items: await rows(env, 'ctcb_edu_notifs?select=*&order=created_at.desc&limit=300') });
    const b = await body();
    if (m === 'POST') {
      const t = b.target || {}; const tg = {};
      if (t.all) tg.all = true; else if (['m', 'f'].includes(t.branch)) { tg.branch = t.branch; if (t.year) tg.year = clean(t.year, 80); } else if (t.year) tg.year = clean(t.year, 80); else if (t.dept) tg.dept = clean(t.dept, 120); else if (t.major) tg.major = clean(t.major, 120); else if (uuid(t.course)) tg.course = t.course; else if (uuid(t.student)) tg.student = t.student; else return bad('حدّد الفئة التي يصلها الإشعار.');
      const title = clean(b.title, 200); if (!title) return bad('عنوان الإشعار مطلوب.');
      const [x] = await db(env, 'ctcb_edu_notifs', { method: 'POST', body: JSON.stringify({ target: tg, title, body: clean(b.body, 4000), by: admin.email }) });
      return ok({ id: x && x.id });
    }
    if (m === 'DELETE') { if (!uuid(b.id)) return bad('معرّف غير صالح.'); await db(env, `ctcb_edu_notifs?id=eq.${b.id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return ok(); }
  }

  // ===== الإحصاءات والتقارير =====
  if (r === 'stats' && m === 'GET') {
    const S = await rows(env, 'ctcb_edu_students?select=id,branch,year,dept,major,active,last_login&limit=50000');
    const C = await rows(env, 'ctcb_edu_courses?select=id,name,code,lectures,settings,published');
    const E = await rows(env, 'ctcb_edu_enroll?select=course_id,student_id&limit=200000');
    const X = await rows(env, 'ctcb_edu_exams?select=id,course_id,title,cfg,questions,published');
    const A = await rows(env, 'ctcb_edu_attempts?select=exam_id,student_id,status,score&limit=200000');
    const AT = await rows(env, 'ctcb_edu_att?select=course_id,lecture_id,student_id,status&limit=500000');
    const by = (k) => { const o = {}; for (const s of S) { const v = s[k] || '—'; o[v] = (o[v] || 0) + 1; } return o; };
    const courses = C.map((c) => {
      const en = E.filter((e) => e.course_id === c.id).map((e) => e.student_id), open = c.lectures.filter((l) => lecOpen(l));
      const ex = X.filter((x) => x.course_id === c.id && x.published);
      const att = AT.filter((a) => a.course_id === c.id);
      const pres = att.filter((a) => a.status === 'p').length, slots = en.length * open.length;
      const exs = ex.map((x) => {
        const out = x.cfg.total || maxOf(x.questions.slice(0, x.cfg.n || 9999)) || 0;
        const g = A.filter((a) => a.exam_id === x.id && a.status === 'graded'), best = {};
        for (const a of g) best[a.student_id] = Math.max(best[a.student_id] ?? -1, +a.score);
        const sc = Object.values(best), passN = sc.filter((v) => out && (v / out) * 100 >= x.cfg.pass).length;
        const took = new Set(A.filter((a) => a.exam_id === x.id).map((a) => a.student_id));
        return { id: x.id, t: x.title, out, n: sc.length, avg: sc.length ? Math.round((sc.reduce((a, b) => a + b, 0) / sc.length) * 10) / 10 : null, pass: passN, fail: sc.length - passN, notTaken: en.filter((s) => !took.has(s)).length };
      });
      const incomplete = en.filter((sid) => open.some((l) => !att.some((a) => a.student_id === sid && a.lecture_id === l.id && a.status === 'p'))).length;
      return { id: c.id, name: c.name, code: c.code, n: en.length, lectures: open.length, attPct: slots ? Math.round((pres / slots) * 1000) / 10 : null, incomplete, exams: exs };
    });
    return ok({ total: S.length, m: S.filter((s) => s.branch === 'm').length, f: S.filter((s) => s.branch === 'f').length, active: S.filter((s) => s.active).length, logged: S.filter((s) => s.last_login).length, byYear: by('year'), byDept: by('dept'), byMajor: by('major'), courses });
  }
  if (r === 'student' && m === 'GET') { // ملف طالب كامل للإدارة
    if (!uuid(q('id'))) return bad('معرّف غير صالح.');
    const [s] = await rows(env, `ctcb_edu_students?id=eq.${q('id')}&select=*`); if (!s) return bad('غير موجود.', 404, 'not found');
    const E = await rows(env, `ctcb_edu_enroll?student_id=eq.${s.id}&select=course_id`);
    const C = E.length ? await rows(env, `ctcb_edu_courses?id=${inList(E.map((e) => e.course_id))}&select=id,name,code`) : [];
    return ok({ student: { ...stuPub(s), active: s.active, last_login: s.last_login }, courses: C });
  }
  return json({ ok: false, error: 'not found' }, 404);
}
