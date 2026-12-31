// منظومة التعلّم: أدوات مشتركة بين واجهة المتدرب (api/lms) وحسابه (api/account) ولوحة التحكم
import { db, clean, certMeta } from './_lib.js';

const enc = encodeURIComponent;
export const rid = (n = 8) => { const A = 'abcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => A[x % A.length]).join(''); };

// ---------- الأسئلة والإعدادات ----------
const pair = (v, n) => { const a = Array.isArray(v) ? v : [v, v]; const x = clean(a[0], n), y = clean(a[1], n); return [x, y || x]; };
export function cleanQ(q) {
  if (!q || typeof q !== 'object') return null;
  const type = ['mc', 'tf', 'ms'].includes(q.type) ? q.type : 'mc';
  const t = pair(q.t, 600); if (!t[0]) return null;
  let o = type === 'tf' ? [['صح', 'True'], ['خطأ', 'False']] : (Array.isArray(q.o) ? q.o : []).slice(0, 8).map((x) => pair(x, 300)).filter((x) => x[0]);
  if (o.length < 2) return null;
  let a;
  if (type === 'ms') { a = [...new Set((Array.isArray(q.a) ? q.a : [q.a]).map((x) => parseInt(x, 10)).filter((x) => x >= 0 && x < o.length))].sort(); if (!a.length) return null; }
  else { a = parseInt(q.a, 10); if (!(a >= 0 && a < o.length)) return null; }
  const id = /^[a-z0-9]{4,12}$/.test(q.id || '') ? q.id : rid(6);
  const x = pair(q.x, 600);
  return { id, type, t, o, a, ...(x[0] ? { x } : {}) };
}
export const cleanQs = (L) => (Array.isArray(L) ? L : []).slice(0, 200).map(cleanQ).filter(Boolean);
const num = (v, d, lo, hi) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function cleanExam(e) {
  e = e && typeof e === 'object' ? e : {};
  const on = !!e.on;
  return { on, n: num(e.n, 5, 1, 50), pass: num(e.pass, 70, 1, 100), tries: num(e.tries, 3, 0, 99), fn: num(e.fn, 10, 1, 100), fpass: num(e.fpass, 70, 1, 100), ftries: num(e.ftries, 3, 0, 99), cert: e.cert === undefined ? on : !!e.cert, cauto: e.cauto === undefined ? true : !!e.cauto, q: cleanQs(e.q) };
}
// يضمن لكل درس معرّفاً ثابتاً حتى لا يضيع تقدّم المتدرب عند إعادة ترتيب الدروس
export const lessonId = (l) => (/^[a-z0-9]{4,12}$/.test((l && l.id) || '') ? l.id : rid(6));

// ---------- الكورس والتسجيل ----------
export async function loadCourse(env, id, pub = true) {
  const f = pub ? '&published=eq.true' : '';
  let r;
  try { r = await db(env, `ctcb_courses?id=eq.${enc(id)}${f}&select=id,info,lessons,exam,published`); }
  catch (e) { r = await db(env, `ctcb_courses?id=eq.${enc(id)}${f}&select=id,info,lessons,published`); }
  const c = r && r[0]; if (!c) return null;
  c.lessons = (c.lessons || []).map((l, k) => ({ ...l, id: l.id || 'k' + k }));
  c.cfg = cleanExam(c.exam || {});
  return c;
}
export async function getEnroll(env, email, course) {
  const r = await db(env, `ctcb_enrollments?email=eq.${enc(email)}&course_id=eq.${enc(course)}&select=*`);
  const e = r && r[0];
  // كود دخول مقفول من لوحة التحكم: يُعامل المتدرب كغير ملتحق حتى يُفتح الكود (يبقى تقدّمه محفوظاً)
  if (e && e.code) { try { const [cc] = (await db(env, `ctcb_course_codes?code=eq.${enc(e.code)}&select=*`)) || []; if (cc && cc.locked) return null; } catch (x) {} }
  return e;
}
const hasQuiz = (c, l) => c.cfg.on && Array.isArray(l.quiz) && l.quiz.length > 0;

// حالة المتدرب في الكورس: ما فُتح من الدروس وما اجتازه، والاختبار النهائي، والإكمال
export function state(c, enr) {
  const P = (enr && enr.progress) || {}, L = P.L || {}, gate = c.cfg.on;
  let open = true; const les = [];
  for (const l of c.lessons) {
    const s = L[l.id] || {}, q = hasQuiz(c, l);
    const done = q ? !!s.p : !!s.v;
    const left = q && c.cfg.tries ? Math.max(0, c.cfg.tries - (s.n || 0)) : null;
    les.push({ id: l.id, q, nq: q ? Math.min(c.cfg.n, l.quiz.length) : 0, done, viewed: !!s.v, best: s.b ?? null, tries: s.n || 0, left, ...(l.soon ? { soon: true } : {}), locked: !!l.soon || (gate ? !open : false) });
    if (gate && !done) open = false;
  }
  const allDone = les.every((x) => x.done);
  const fq = c.cfg.on && c.cfg.q.length > 0, F = P.F || {};
  const fin = fq ? { on: true, n: Math.min(c.cfg.fn, c.cfg.q.length), pass: c.cfg.fpass, open: allDone, done: !!F.p, best: F.b ?? null, tries: F.n || 0, left: c.cfg.ftries ? Math.max(0, c.cfg.ftries - (F.n || 0)) : null } : { on: false };
  const complete = les.length > 0 && allDone && (!fq || !!F.p);
  const doneN = les.filter((x) => x.done).length + (fq && F.p ? 1 : 0), total = les.length + (fq ? 1 : 0);
  return { les, fin, complete, pct: total ? Math.round((doneN / total) * 100) : 0 };
}

const lecN = (n) => (n === 1 ? 'محاضرة واحدة' : n === 2 ? 'محاضرتان' : n <= 10 ? `${n} محاضرات` : `${n} محاضرة`);
// شهادة إتمام تلقائية بنفس تسلسل شهادات المتدربين (ARC-CR-السنة-الرقم)
export async function issueCert(env, enr, c) {
  if (enr.cert_code) return enr.cert_code;
  const y = new Date().getFullYear();
  const rows = (await db(env, `ctcb_certs?code=like.ARC-CR-${y}-*&select=code`).catch(() => [])) || [];
  let mx = 0; for (const r of rows) { const m = /^ARC-CR-\d{4}-(\d+)$/.exec(r.code || ''); if (m) mx = Math.max(mx, +m[1]); }
  const tr = c.info && c.info.tr ? String(c.info.tr) : '';
  const meta = { k: 'cr', ct: 'cr', lang: 'bi', ...(tr && /^[a-z0-9-]+$/.test(tr) ? { ts: tr } : {}), pe: clean((c.info.t || [])[1], 200), ld: 'كورس مسجل عبر منصة المركز', lde: 'Recorded course on the center platform' };
  for (let k = 1; k <= 5; k++) {
    const code = `ARC-CR-${y}-${String(mx + k).padStart(4, '0')}`;
    try {
      await db(env, 'ctcb_certs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code, name: clean(enr.name || enr.email, 160), program: clean((c.info.t || [])[0], 200), duration: clean(((c.info.dur || [])[0]) || lecN(c.lessons.length), 200), issued: new Date().toISOString().slice(0, 10), email: enr.email, note: `إتمام كورس مسجل (${c.id})\n@@${JSON.stringify(meta)}` }) });
      return code;
    } catch (e) { /* رقم مكرر: نجرّب التالي */ }
  }
  return null;
}

// ---------- البرامج والمدربون (لربط الحجوزات بالدورة ومدربها) ----------
let SD = null, SDat = 0;
export async function siteData(env, origin) {
  if (SD && Date.now() - SDat < 120000) return SD;
  let P = null, T = null;
  try { const r = await db(env, 'ctcb_content?key=in.(P,T)&select=key,data'); for (const x of r || []) { if (x.key === 'P') P = x.data; if (x.key === 'T') T = x.data; } } catch (e) {}
  if (!Array.isArray(P) || !Array.isArray(T)) {
    // البيانات الافتراضية من ملفات الموقع نفسه (ASSETS في Cloudflare Pages)
    try { const url = origin + '/data/defaults.json'; const r = env.ASSETS ? await env.ASSETS.fetch(new Request(url)) : await fetch(url); const d = await r.json(); if (!Array.isArray(P)) P = d.P; if (!Array.isArray(T)) T = d.T; } catch (e) {}
  }
  SD = { P: Array.isArray(P) ? P : [], T: Array.isArray(T) ? T : [] }; SDat = Date.now();
  return SD;
}
export const norm = (s) => String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, '');
export function progIndex(P, name) {
  const n = norm(name); if (n.length < 4) return -1;
  let i = P.findIndex((p) => p && (norm(p[3]) === n || norm(p[4]) === n)); if (i >= 0) return i;
  i = P.findIndex((p) => p && [norm(p[3]), norm(p[4])].some((x) => x.length > 6 && (x.includes(n) || n.includes(x))));
  return i;
}
const progTrainers = (T, i) => T.filter((r) => r && ((r.c || []).map(Number).includes(i) || (r.p || []).map(Number).includes(i))).map((r) => r.s);
const progLine = (msg) => { const m = String(msg || '').match(/^(?:البرنامج|Program)\s*:\s*(.+)$/m); return m ? m[1].trim() : ''; };
export const isReg = (kind) => /تسجيل|registration/i.test(kind || '') && !/عرض سعر|quote/i.test(kind || '');

// ما يحق للعضو تقييمه: الدورات التي سُجّل فيها فعلياً (مؤكدة أو مكتملة) ومدربوها
export async function eligibility(env, m, origin, pre = {}) {
  const em = m.email.toLowerCase(), { P, T } = await siteData(env, origin);
  const C = new Map();
  const add = (k, t, done, trs, src) => { const x = C.get(k) || { k, t, done: false, tr: [], src }; x.done = x.done || !!done; for (const s of trs || []) if (s && !x.tr.includes(s)) x.tr.push(s); if (!x.t || (!x.t[0] && t)) x.t = t; C.set(k, x); };
  const byProg = (name, done, extraTr, src) => {
    const i = progIndex(P, name);
    if (i >= 0) add('p:' + i, [P[i][3], P[i][4]], done, [...progTrainers(T, i), ...(extraTr || [])], src);
    else if (norm(name).length >= 4) add('c:' + norm(name).slice(0, 60), [clean(name, 200), clean(name, 200)], done, extraTr, src);
  };
  // 1) الكورسات المسجلة التي التحق بها بحسابه
  const enr = pre.enr || (await db(env, `ctcb_enrollments?email=eq.${enc(em)}&select=course_id,status,cert_code`).catch(() => [])) || [];
  const lmsCerts = new Set(enr.map((e) => e.cert_code).filter(Boolean));
  if (enr.length) {
    const ids = [...new Set(enr.map((e) => e.course_id))].map((x) => `"${x}"`).join(',');
    const cs = (await db(env, `ctcb_courses?id=in.(${enc(ids)})&select=id,info`).catch(() => [])) || [];
    for (const e of enr) { const c = cs.find((x) => x.id === e.course_id); if (c) add('rc:' + c.id, c.info.t || [c.id, c.id], e.status === 'completed', c.info.tr ? [c.info.tr] : [], 'rc'); }
  }
  // 2) طلبات التسجيل المؤكدة أو المكتملة
  for (const r of pre.req || []) {
    if (!isReg(r.kind) || !['ok', 'comp'].includes(r.status)) continue;
    const pi = r.meta && Number.isInteger(r.meta.p) ? r.meta.p : -1;
    if (pi >= 0 && P[pi]) add('p:' + pi, [P[pi][3], P[pi][4]], r.status === 'comp', progTrainers(T, pi), 'req');
    else { const n = progLine(r.message); if (n) byProg(n, r.status === 'comp', [], 'req'); }
  }
  // 3) الشهادات الصادرة ببريده (دورات مكتملة)
  for (const c of pre.certs || []) {
    if (/^ARC-TR-/.test(c.code || '') || lmsCerts.has(c.code)) continue; // شهادة كورس مسجل محسوبة أعلاه
    const mt = certMeta(c.note).meta || {};
    byProg(c.program, true, mt.ts ? [mt.ts] : [], 'cert');
  }
  // 4) ما أضافته الإدارة يدوياً في ملفه التدريبي
  const D = m.data || {};
  for (const x of D.booked || []) byProg(x.t, false, [], 'adm');
  for (const x of D.done || []) byProg(x.t, true, [], 'adm');
  const list = [...C.values()];
  const trs = [...new Set(list.flatMap((x) => x.tr))].filter((s) => T.some((r) => r && r.s === s));
  return { courses: list, trainers: trs };
}
