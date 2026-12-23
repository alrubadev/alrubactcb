// بوابة المدربين: دخول برمز يصل إلى البريد، ولوحة خاصة بالمدرب، وكل تعديل يرسله يمر باعتماد إدارة الموقع
import { json, db, clean, sendMail, hmac, signToken, readToken } from './_lib.js';

const enc = encodeURIComponent, DAY = 864e5, SITE = 'https://alrubactcb.com', PORTAL = SITE + '/trainer-portal/';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const pair = (v, n = 400) => { const a = Array.isArray(v) ? v : ['', '']; const ar = clean(a[0], n), en = clean(a[1], n); return [ar, en || ar]; };
const pairs = (v, max = 30, n = 300) => (Array.isArray(v) ? v : []).slice(0, max).map((x) => pair(x, n)).filter((x) => x[0]);
// الحقول التي يستطيع المدرب طلب تعديلها في ملفه (الصورة والقسم والبرامج من صلاحية الإدارة فقط)
const PROFILE = { n: 'pair', r: 'pair', y: 'text', sum: 'area', sp: 'pairs', edu: 'pairs', job: 'pairs', ex: 'pairs', cert: 'pairs', li: 'url', s: 'slug' };
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9]|-(?!-)){1,14}[a-z0-9]$/;
const slugTaken = (T, s, own) => (T || []).some((x) => x && x.s !== own && (x.s === s || (x.al || []).includes(s)));
// مدرب غُيّر اسم رابطه قبل حفظ الاسم القديم: يُستدل عليه بالاسم من بيانات الموقع الأصلية ليحتفظ بصورته وروابطه القديمة
export function healT(T, DT) { if (!Array.isArray(T) || !Array.isArray(DT)) return T; for (const x of T) { if (!x || x.img || x.ps || !x.n || DT.some((d) => d && d.s === x.s)) continue; const d = DT.find((d) => d && d.n && d.n[0] === x.n[0] && d.s !== x.s && !T.some((y) => y && y.s === d.s)); if (d) { x.ps = d.s; x.al = [...new Set([...(x.al || []), d.s])]; } } return T; }
// تغيير اسم رابط المدرب: نقل حسابه وطلباته ورسائله إلى الاسم الجديد
export async function renameTrainerData(env, from, to) {
  if (!from || !to || from === to) return;
  const H = { method: 'PATCH', headers: { Prefer: 'return=minimal' } };
  await db(env, `ctcb_trainer_accounts?slug=eq.${enc(from)}`, { ...H, body: JSON.stringify({ slug: to }) }).catch(() => {});
  await db(env, `ctcb_trainer_edits?slug=eq.${enc(from)}`, { ...H, body: JSON.stringify({ slug: to }) }).catch(() => {});
  await db(env, `ctcb_trainer_msgs?slug=eq.${enc(from)}`, { ...H, body: JSON.stringify({ slug: to }) }).catch(() => {});
}
export const PROFILE_LABELS = { n: 'الاسم مع اللقب', r: 'الصفة / الوظيفة الحالية', y: 'سنوات الخبرة', sum: 'النبذة', sp: 'التخصصات', edu: 'المؤهلات العلمية', job: 'المناصب والخبرات العملية', ex: 'مجالات الخبرة', cert: 'الشهادات المهنية', li: 'رابط LinkedIn', s: 'رابط الصفحة' };
// وثائق المدربين: تُقدَّم من داخل البوابة فقط (الرابط المباشر محجوب في functions/_middleware.js)
const DOCS = { agreement: ['/assets/docs/trainer-agreement.pdf', 'اتفاقية تعاون تدريبي.pdf'], policy: ['/assets/docs/trainer-financial-policy.pdf', 'سياسة الحقوق المالية للمدربين.pdf'] };
async function docResponse(env, request, k, attach) {
  const r = await env.ASSETS.fetch(new URL(DOCS[k][0], request.url));
  if (!r.ok) return json({ ok: false, error: 'notfound' }, 404);
  return new Response(r.body, { headers: { 'content-type': 'application/pdf', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': `${attach ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(DOCS[k][1])}` } });
}
const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];

// ===== بيانات الموقع (من لوحة التحكم، أو الافتراضية من ملفات الموقع) =====
export async function site(env, request, keys) {
  const out = {};
  try { for (const r of (await db(env, `ctcb_content?key=in.(${keys.join(',')})&select=key,data`)) || []) out[r.key] = r.data; } catch (e) {}
  if (keys.some((k) => out[k] === undefined || out[k] === null) || keys.includes('T')) {
    try { const r = await env.ASSETS.fetch(new URL('/data/defaults.json', request.url)); const d = r.ok ? await r.json() : {}; for (const k of keys) if (out[k] === undefined || out[k] === null) out[k] = d[k]; if (keys.includes('T')) healT(out.T, d.T); } catch (e) {}
  }
  return out;
}
// ===== المحاضرات المباشرة (زووم / قوقل ميت) =====
// الجلسات محفوظة في المفتاح الخاص LIVE (لا يُرسل للزوار). المدرب لا يرى رابط الإشراف أبداً،
// ويطلبه من الخادم فقط حين تكون الجلسة مفتوحة: فعّلتها الإدارة يدوياً، أو حلّ وقت الفتح التلقائي الذي اعتمدته.
export function liveOpen(x, now = Date.now()) {
  if (!x || x.off) return false;
  const at = Date.parse(x.at || ''), end = at + (Math.max(15, +x.dur || 60) + 60) * 60000;
  if (x.on) return true;
  if (+x.auto > 0 && x.ok && Number.isFinite(at)) return now >= at - (+x.auto) * 60000 && now <= end;
  return false;
}
export const zoomReady = (env) => !!(env.ZOOM_ACCOUNT_ID && env.ZOOM_CLIENT_ID && env.ZOOM_CLIENT_SECRET);
async function zoomToken(env) {
  const r = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${enc(env.ZOOM_ACCOUNT_ID)}`, { method: 'POST', headers: { authorization: 'Basic ' + btoa(`${env.ZOOM_CLIENT_ID}:${env.ZOOM_CLIENT_SECRET}`) } });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.access_token) throw new Error('zoom-auth'); return j.access_token;
}
export async function zoomApi(env, path, opt = {}) {
  const tk = await zoomToken(env);
  const r = await fetch('https://api.zoom.us/v2' + path, { ...opt, headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json', ...(opt.headers || {}) } });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error('zoom-' + (j.code || r.status)); return j;
}
async function loadLive(env) { const [r] = (await db(env, 'ctcb_content?key=eq.LIVE&select=data').catch(() => [])) || []; const d = (r && r.data) || {}; return { ...d, items: Array.isArray(d.items) ? d.items : [] }; }
const livePub = (x) => ({ id: x.id, t: x.t || '', at: x.at || '', dur: +x.dur || 60, plat: x.plat || 'zoom', join: x.join || '', note: x.note || '', open: liveOpen(x), auto: +x.auto || 0, ok: !!x.ok, on: !!x.on, started: x.started || '', hasHost: !!(x.host || x.zid) });

async function saveContent(env, key, data) {
  await db(env, 'ctcb_content', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key, data, updated_at: new Date().toISOString() }) });
}
const progsOf = (T, P, slug) => { const t = (T || []).find((x) => x && x.s === slug); return t ? [...new Set([...(t.c || []), ...(t.p || [])].map(Number))].filter((i) => P[i]) : []; };

// ===== الجلسة =====
async function account(env, slug) { const [a] = (await db(env, `ctcb_trainer_accounts?slug=eq.${enc(slug)}&select=*`)) || []; return a; }
export async function trainerSession(env, request) {
  const s = await readToken(env, (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!s || s.k !== 'tr' || !s.s) return null;
  let a = await account(env, s.s).catch(() => null);
  if (!a) { // اسم الرابط تغيّر بعد تسجيل الدخول
    const S = await site(env, request, ['T']); const t = (S.T || []).find((x) => x && (x.al || []).includes(s.s));
    if (t) a = await account(env, t.s).catch(() => null);
  }
  return a && a.active && a.email === s.e ? a : null;
}

// ===== مقابل المدرب (نفس حساب لوحة التحكم) =====
const dN = (v) => { const n = parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
function dueCalc(e, cfg) {
  const C = { cur: 'دولار', live: 40, online: 40, rec_t: 50, rec_c: 30, hyb: 20, cap: 15, ...(cfg || {}) };
  const g = dN(e.gross), ref = dN(e.ref), fee = dN(e.fee), cost = dN(e.cost), capAmt = (g * C.cap) / 100, costUsed = C.cap > 0 ? Math.min(cost, capAmt) : cost;
  const net = Math.max(0, g - ref - fee - costUsed), model = e.model || (e.kind === 'corp' || e.kind === 'buy' ? 'fixed' : 'share');
  const pct = e.pct !== '' && e.pct !== undefined && e.pct !== null ? dN(e.pct) : model === 'hybrid' ? C.hyb : C[e.kind] ?? C.live;
  let due = 0;
  if (model === 'share') due = (net * pct) / 100; else if (model === 'fixed') due = dN(e.fixed); else if (model === 'hours') due = dN(e.hrs) * dN(e.rate);
  else due = dN(e.base) + (dN(e.n) >= dN(e.thr) ? (net * pct) / 100 : 0);
  const paid = (e.pay || []).reduce((s, p) => s + dN(p.a), 0);
  return { due: Math.round(due * 100) / 100, paid: Math.round(paid * 100) / 100, bal: Math.round((due - paid) * 100) / 100, cur: C.cur };
}

// ===== واجهة المدرب =====
export async function trainerApi(ctx, route) {
  const { request, env } = ctx, method = request.method, u = new URL(request.url);
  const body = async () => { try { return await request.json(); } catch (e) { return {}; } };

  if (method === 'POST' && route === 'code') {
    const b = await body(), email = clean(b.email, 160).toLowerCase();
    if (!EMAIL.test(email)) return json({ ok: false, error: 'invalid' }, 400);
    let a; try { [a] = (await db(env, `ctcb_trainer_accounts?email=eq.${enc(email)}&select=*`)) || []; } catch (e) { return json({ ok: false, error: 'off' }, 503); }
    if (!a || !a.active) { await wait(300); return json({ ok: false, error: 'nouser' }, 404); }
    if (a.code_sent_at && Date.now() - new Date(a.code_sent_at).getTime() < 45e3) return json({ ok: false, error: 'wait' }, 429);
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await db(env, `ctcb_trainer_accounts?slug=eq.${enc(a.slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code_hash: await hmac(env, `trcode:${email}:${code}`), code_exp: new Date(Date.now() + 10 * 60e3).toISOString(), code_tries: 0, code_sent_at: new Date().toISOString() }) });
    const ok = await sendMail(env, { to: email, kind: 'trainer-code', subject: `رمز دخول بوابة المدرب: ${code} · مركز الربى`, text: `مرحباً،\n\nرمز الدخول إلى بوابة المدرب في موقع مركز الربى للتدريب وبناء القدرات:\n\n${code}\n\nالرمز صالح لمدة 10 دقائق. إن لم تطلبه فتجاهل هذه الرسالة.` });
    return ok ? json({ ok: true }) : json({ ok: false, error: 'mail' }, 502);
  }
  if (method === 'POST' && route === 'verify') {
    const b = await body(), email = clean(b.email, 160).toLowerCase(), code = String(b.code || '').replace(/\D/g, '');
    await wait(350);
    let a; try { [a] = (await db(env, `ctcb_trainer_accounts?email=eq.${enc(email)}&select=*`)) || []; } catch (e) { return json({ ok: false, error: 'off' }, 503); }
    if (!a || !a.active || !a.code_hash || new Date(a.code_exp).getTime() < Date.now() || (a.code_tries || 0) >= 5) return json({ ok: false, error: 'expired' }, 400);
    if (a.code_hash !== (await hmac(env, `trcode:${email}:${code}`))) {
      await db(env, `ctcb_trainer_accounts?slug=eq.${enc(a.slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code_tries: (a.code_tries || 0) + 1 }) });
      return json({ ok: false, error: 'code' }, 400);
    }
    await db(env, `ctcb_trainer_accounts?slug=eq.${enc(a.slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code_hash: null, code_exp: null, code_tries: 0, last_login: new Date().toISOString() }) });
    return json({ ok: true, token: await signToken(env, { k: 'tr', s: a.slug, e: a.email, exp: Date.now() + 30 * DAY }) });
  }

  // التبديل من حساب العضو في الموقع إلى بوابة المدرب لنفس البريد، دون رمز جديد
  if (method === 'POST' && route === 'switch') {
    const s = await readToken(env, (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
    if (!s || s.k || !s.id || !s.e) return json({ ok: false, error: 'auth' }, 401);
    const [m] = (await db(env, `ctcb_members?id=eq.${enc(s.id)}&select=id,email,verified`).catch(() => [])) || [];
    if (!m || m.email !== s.e || !m.verified) return json({ ok: false, error: 'auth' }, 401);
    const [a] = (await db(env, `ctcb_trainer_accounts?email=eq.${enc(m.email.toLowerCase())}&select=*`).catch(() => [])) || [];
    if (!a || !a.active) return json({ ok: false, error: 'nouser' }, 404);
    await db(env, `ctcb_trainer_accounts?slug=eq.${enc(a.slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_login: new Date().toISOString() }) }).catch(() => {});
    return json({ ok: true, token: await signToken(env, { k: 'tr', s: a.slug, e: a.email, exp: Date.now() + 30 * DAY }) });
  }

  const a = await trainerSession(env, request);
  if (!a) return json({ ok: false, error: 'auth' }, 401);
  // والعكس: من بوابة المدرب إلى حسابه في الموقع إن كان له حساب بنفس البريد
  if (method === 'POST' && route === 'to-member') {
    const [m] = (await db(env, `ctcb_members?email=eq.${enc(a.email)}&select=id,email,verified`).catch(() => [])) || [];
    if (!m || !m.verified) return json({ ok: false, error: 'nomember' }, 404);
    return json({ ok: true, token: await signToken(env, { id: m.id, e: m.email, exp: Date.now() + 120 * DAY }) });
  }
  const slug = a.slug;

  if (route === 'me' && method === 'GET') {
    const S = await site(env, request, ['P', 'PD', 'PIMG', 'T', 'E', 'DUES']);
    const P = S.P || [], T = S.T || [], PD = S.PD || {}, E = S.E || [];
    const t = T.find((x) => x && x.s === slug);
    if (!t) return json({ ok: false, error: 'notrainer' }, 404);
    const mine = progsOf(T, P, slug);
    const today = new Date().toISOString().slice(0, 10);
    const [reqs, ratings, edits, msgs, courses, stats] = await Promise.all([
      db(env, 'ctcb_requests?select=status,meta,created_at&meta=not.is.null&limit=20000').catch(() => []),
      db(env, `ctcb_ratings?status=eq.visible&select=kind,target,stars,comment,created_at,ctx`).catch(() => []),
      db(env, `ctcb_trainer_edits?slug=eq.${enc(slug)}&select=*&order=created_at.desc&limit=60`).catch(() => []),
      db(env, `ctcb_trainer_msgs?slug=eq.${enc(slug)}&select=id,sender,body,created_at,read_trainer&order=created_at.asc&limit=300`).catch(() => []),
      db(env, 'ctcb_courses?select=id,info,published').catch(() => []),
      db(env, `ctcb_stats?key=in.(${[slug, ...((S.T || []).find((x) => x && x.s === slug)?.al || [])].map((k) => '"' + enc('p:/trainer/' + k) + '"').join(',')})&select=day,n`).catch(() => []),
    ]);
    const since90 = new Date(Date.now() - 90 * DAY).toISOString();
    const prog = mine.map((i) => {
      const R = (reqs || []).filter((r) => r.meta && +r.meta.p === i);
      const rt = (ratings || []).filter((r) => r.kind === 'course' && r.target === 'p:' + i);
      const ev = E.filter((e) => +e[0] === i && !e[5] && (+e[1] >= 9999 || `${e[1]}-${String(e[2]).padStart(2, '0')}-${String(e[3]).padStart(2, '0')}` >= today)).map((e) => ({ soon: +e[1] >= 9999, d: +e[1] >= 9999 ? null : `${e[1]}-${String(e[2]).padStart(2, '0')}-${String(e[3]).padStart(2, '0')}`, mode: e[4] }));
      const d = PD[i] || PD[String(i)] || {};
      return { i, cat: P[i][0], hours: P[i][1], lvl: P[i][2], t: [P[i][3], P[i][4]], ...(() => { const m = S.PIMG && (S.PIMG[i] || S.PIMG[String(i)]); return { pslug: m && /^[a-z0-9-]+$/.test(m[0] || '') ? m[0] : '', img: !m ? '' : m[2] ? m[2] : `/assets/programs/${m[0]}.jpg` }; })(), ax: d.ax || [], out: d.out || [], aud: d.aud || null, events: ev,
        reg: { total: R.length, confirmed: R.filter((r) => ['ok', 'comp', 'done'].includes(r.status)).length, last90: R.filter((r) => r.created_at >= since90).length },
        rating: rt.length ? { avg: Math.round((rt.reduce((s, r) => s + r.stars, 0) / rt.length) * 10) / 10, n: rt.length } : null };
    });
    // الكورسات المسجلة التي هو مدربها
    const rc = (courses || []).filter((c) => c.info && (c.info.tr === slug || (t.al || []).includes(c.info.tr)));
    let rcs = [];
    if (rc.length) {
      const ids = rc.map((c) => `"${c.id}"`).join(',');
      const en = (await db(env, `ctcb_enrollments?course_id=in.(${enc(ids)})&select=course_id,status,progress`).catch(() => [])) || [];
      rcs = rc.map((c) => { const L = en.filter((e) => e.course_id === c.id); const sc = []; for (const e of L) { const pr = e.progress || {}; for (const v of Object.values(pr.L || {})) if (v && typeof v.b === 'number') sc.push(v.b); if (pr.F && typeof pr.F.b === 'number') sc.push(pr.F.b); }
        const rt = (ratings || []).filter((r) => r.kind === 'course' && r.target === 'rc:' + c.id);
        return { id: c.id, t: c.info.t || [c.id, c.id], published: c.published !== false, enrolled: L.length, completed: L.filter((e) => e.status === 'completed').length, quizAvg: sc.length ? Math.round(sc.reduce((s, v) => s + v, 0) / sc.length) : null, rating: rt.length ? { avg: Math.round((rt.reduce((s, r) => s + r.stars, 0) / rt.length) * 10) / 10, n: rt.length } : null }; });
    }
    const mineR = (ratings || []).filter((r) => (r.kind === 'trainer' && r.target === slug) || (r.kind === 'course' && (mine.some((i) => r.target === 'p:' + i) || rc.some((c) => r.target === 'rc:' + c.id))));
    const trR = mineR.filter((r) => r.kind === 'trainer');
    const D = S.DUES || {}, dues = (Array.isArray(D.items) ? D.items : []).filter((e) => e && e.tr === slug).map((e) => ({ prog: e.prog || '', kind: e.kind || '', d1: e.d1 || '', d2: e.d2 || '', n: e.n || '', ...dueCalc(e, D.cfg) })).sort((x, y) => String(y.d1).localeCompare(String(x.d1)));
    const views = (stats || []).reduce((o, s) => { const d = Date.now() - Date.parse(s.day); if (d <= 30 * DAY) o.d30 += s.n; if (d <= 90 * DAY) o.d90 += s.n; o.all += s.n; return o; }, { d30: 0, d90: 0, all: 0 });
    const [mem] = (await db(env, `ctcb_members?email=eq.${enc(a.email)}&verified=eq.true&select=id`).catch(() => [])) || [];
    const LV = await loadLive(env); const live = LV.items.filter((x) => x && x.tr === slug && !x.off).sort((x, y) => String(x.at).localeCompare(String(y.at))).map(livePub);
    return json({ ok: true, slug, email: a.email, member: !!mem, live, agreed: a.agreed || {}, avail: a.avail || null, trainer: t,
      programs: prog, recorded: rcs, ratings: { trainer: trR.length ? { avg: Math.round((trR.reduce((s, r) => s + r.stars, 0) / trR.length) * 10) / 10, n: trR.length } : null, recent: mineR.filter((r) => r.comment).sort((x, y) => (x.created_at < y.created_at ? 1 : -1)).slice(0, 30).map((r) => ({ kind: r.kind, target: r.target, stars: r.stars, comment: r.comment, at: r.created_at })), monthly: Object.entries(mineR.reduce((o, r) => { const k = String(r.created_at).slice(0, 7); (o[k] = o[k] || [0, 0]); o[k][0] += r.stars; o[k][1]++; return o; }, {})).sort().slice(-12).map(([m, [s, n]]) => ({ m, avg: Math.round((s / n) * 10) / 10, n })) },
      dues, views, edits: edits || [], msgs: msgs || [], docs: { policy: 1, agreement: 1 } });
  }

  if (route === 'edit' && method === 'POST') {
    const b = await body(), kind = String(b.kind || '');
    const S = await site(env, request, ['P', 'PD', 'T']);
    const t = (S.T || []).find((x) => x && x.s === slug); if (!t) return json({ ok: false, error: 'notrainer' }, 404);
    let target = '', data = null, prev = null;
    if (kind === 'profile') {
      data = {}; prev = {};
      const d = b.data || {};
      for (const [k, ty] of Object.entries(PROFILE)) {
        if (!(k in d)) continue;
        if (ty === 'slug') {
          const v = String(d.s || '').trim().toLowerCase(); if (!v || v === t.s) continue;
          if (!SLUG_RE.test(v)) return json({ ok: false, error: 'invalid', detail: 'رابط الصفحة: من 3 إلى 16 حرفاً، أحرف إنجليزية صغيرة وأرقام وشرطة، ولا يبدأ أو ينتهي بشرطة' }, 400);
          if (slugTaken(S.T, v, t.s) && !(t.al || []).includes(v)) return json({ ok: false, error: 'dup', detail: 'هذا الرابط مستخدم، اختر اسماً آخر' }, 409);
          data.s = v; prev.s = t.s; continue;
        }
        let v = ty === 'pair' ? pair(d[k], 200) : ty === 'area' ? pair(d[k], 2500) : ty === 'pairs' ? pairs(d[k]) : ty === 'url' ? (/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[^\s"'<>]{2,120}$/i.test(String(d[k] || '').trim()) ? String(d[k]).trim() : '') : clean(d[k], 20);
        if (JSON.stringify(v) !== JSON.stringify(t[k] ?? (ty === 'pairs' ? [] : ty === 'pair' || ty === 'area' ? ['', ''] : ''))) { data[k] = v; prev[k] = t[k] ?? null; }
      }
      if (data.n && !data.n[0]) return json({ ok: false, error: 'invalid', detail: 'الاسم مطلوب' }, 400);
      if (!Object.keys(data).length) return json({ ok: false, error: 'nochange' }, 400);
    } else if (kind === 'program') {
      const i = parseInt(b.target, 10); if (!progsOf(S.T, S.P || [], slug).includes(i)) return json({ ok: false, error: 'forbidden' }, 403);
      target = String(i); const cur = (S.PD || {})[i] || (S.PD || {})[String(i)] || {};
      data = { ax: pairs((b.data || {}).ax, 25), out: pairs((b.data || {}).out, 25), note: clean((b.data || {}).note, 800) };
      if (!data.ax.length && !data.out.length) return json({ ok: false, error: 'invalid' }, 400);
      prev = { ax: cur.ax || [], out: cur.out || [] };
    } else if (kind === 'avail') {
      const d = b.data || {};
      data = { days: (Array.isArray(d.days) ? d.days : []).filter((x) => DAYS.includes(x)), slots: (Array.isArray(d.slots) ? d.slots : []).filter((x) => ['am', 'pm', 'eve'].includes(x)), modes: (Array.isArray(d.modes) ? d.modes : []).filter((x) => ['h', 'o', 'b'].includes(x)), from: /^\d{4}-\d{2}-\d{2}$/.test(d.from || '') ? d.from : '', to: /^\d{4}-\d{2}-\d{2}$/.test(d.to || '') ? d.to : '', note: clean(d.note, 600) };
      if (!data.days.length && !data.note) return json({ ok: false, error: 'invalid' }, 400);
      prev = a.avail || null;
    } else if (kind === 'proposal') {
      const d = b.data || {};
      data = { t: pair(d.t, 200), cat: clean(d.cat, 10), hours: Math.min(500, Math.max(0, parseInt(d.hours, 10) || 0)), aud: pair(d.aud, 600), ax: pairs(d.ax, 25), out: pairs(d.out, 25), mode: ['h', 'o', 'b'].includes(d.mode) ? d.mode : '', note: clean(d.note, 1500) };
      if (!data.t[0] || !data.ax.length) return json({ ok: false, error: 'invalid', detail: 'العنوان ومحور واحد على الأقل مطلوبان' }, 400);
      target = 'new-' + Date.now().toString(36);
    } else return json({ ok: false, error: 'invalid' }, 400);
    // طلب واحد معلّق لكل عنصر: الإرسال الجديد يحل محل السابق المعلّق
    if (kind !== 'proposal') await db(env, `ctcb_trainer_edits?slug=eq.${enc(slug)}&kind=eq.${kind}&target=eq.${enc(target)}&status=eq.pending`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'withdrawn', decided_at: new Date().toISOString(), decided_by: 'trainer' }) }).catch(() => {});
    const [row] = await db(env, 'ctcb_trainer_edits', { method: 'POST', body: JSON.stringify({ slug, kind, target, data, prev }) });
    const KN = { profile: 'تعديل الملف التعريفي', program: 'تعديل محتوى برنامج', avail: 'تحديث الأوقات المتاحة', proposal: 'اقتراح برنامج جديد' };
    ctx.waitUntil(sendMail(env, { kind: 'trainer-edit', subject: `${KN[kind]} بانتظار الاعتماد - ${(t.n || [])[0] || slug}`, text: `أرسل المدرب ${(t.n || [])[0] || slug} طلب «${KN[kind]}» من بوابة المدرب.\n\nللمراجعة والاعتماد: لوحة التحكم ← بوابة المدربين ← بانتظار الاعتماد` }).catch(() => {}));
    return json({ ok: true, id: row && row.id });
  }
  if (route === 'edit' && method === 'DELETE') {
    const id = u.searchParams.get('id') || '';
    if (!/^[0-9a-f-]{36}$/.test(id)) return json({ ok: false, error: 'invalid' }, 400);
    await db(env, `ctcb_trainer_edits?id=eq.${id}&slug=eq.${enc(slug)}&status=eq.pending`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'withdrawn', decided_at: new Date().toISOString(), decided_by: 'trainer' }) });
    return json({ ok: true });
  }
  if (route === 'doc' && method === 'GET') {
    const k = u.searchParams.get('k'); if (!DOCS[k]) return json({ ok: false, error: 'invalid' }, 400);
    return docResponse(env, request, k);
  }
  // بدء المحاضرة: يُعاد رابط الإشراف فقط إن كانت الجلسة مفتوحة الآن
  if (route === 'live-start' && method === 'POST') {
    const b = await request.json().catch(() => ({})); const LV = await loadLive(env); const x = LV.items.find((y) => y && y.id === b.id && y.tr === slug);
    if (!x) return json({ ok: false, error: 'notfound' }, 404);
    if (!liveOpen(x)) return json({ ok: false, error: 'closed', detail: 'المحاضرة لم تُفعَّل بعد من إدارة المركز' }, 403);
    let url = x.host || '';
    if (x.zid && zoomReady(env)) { try { const m = await zoomApi(env, '/meetings/' + enc(x.zid)); url = m.start_url || url; } catch (e) { if (!url) return json({ ok: false, error: 'zoom', detail: 'تعذّر الاتصال بزووم الآن، حاول بعد قليل أو راسل الإدارة' }, 502); } }
    if (!url) return json({ ok: false, error: 'nolink', detail: 'لم تُضف الإدارة رابط الإشراف لهذه المحاضرة بعد' }, 409);
    x.started = new Date().toISOString(); x.starts = (+x.starts || 0) + 1; await saveContent(env, 'LIVE', LV);
    return json({ ok: true, url });
  }
  if (route === 'agree' && method === 'POST') {
    const b = await body(); if (!['policy', 'agreement'].includes(b.doc)) return json({ ok: false, error: 'invalid' }, 400);
    const ag = { ...(a.agreed || {}), [b.doc]: new Date().toISOString() };
    await db(env, `ctcb_trainer_accounts?slug=eq.${enc(slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ agreed: ag }) });
    return json({ ok: true, agreed: ag });
  }
  if (route === 'msg' && method === 'POST') {
    const b = await body(), text = clean(b.body, 3000); if (text.length < 2) return json({ ok: false, error: 'invalid' }, 400);
    await db(env, 'ctcb_trainer_msgs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ slug, sender: 'trainer', body: text, by_email: a.email, read_trainer: true }) });
    ctx.waitUntil(sendMail(env, { kind: 'trainer-msg', subject: `رسالة من مدرب عبر بوابة المدربين - ${slug}`, text: `${text}\n\n— للرد: لوحة التحكم ← بوابة المدربين ← الرسائل`, replyTo: a.email }).catch(() => {}));
    return json({ ok: true });
  }
  if (route === 'read' && method === 'POST') {
    await db(env, `ctcb_trainer_msgs?slug=eq.${enc(slug)}&sender=eq.admin&read_trainer=eq.false`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ read_trainer: true }) }).catch(() => {});
    return json({ ok: true });
  }
  return json({ ok: false, error: 'not found' }, 404);
}

// ===== لوحة التحكم: الحسابات والاعتماد والرسائل =====
export async function trainerAdmin(ctx, admin, route, body) {
  const { request, env } = ctx, m = request.method, u = new URL(request.url);
  if (route === 'trainers/doc' && m === 'GET') { const k = u.searchParams.get('k'); if (!DOCS[k]) return json({ ok: false, error: 'invalid' }, 400); return docResponse(env, request, k, true); }
  if (route === 'trainers/accounts') {
    if (m === 'GET') { try { return json({ ok: true, items: (await db(env, 'ctcb_trainer_accounts?select=slug,email,active,created_at,invited_at,last_login,agreed,avail')) || [] }); } catch (e) { return json({ ok: false, error: 'off', detail: 'شغّل supabase/phase5.sql أولاً' }, 503); } }
    if (m === 'PUT') {
      const b = await body(), slug = clean(b.slug, 80), email = clean(b.email, 160).toLowerCase();
      if (!/^[a-z0-9-]+$/.test(slug) || !EMAIL.test(email)) return json({ ok: false, error: 'invalid', detail: 'أدخل بريداً صحيحاً' }, 400);
      const dup = (await db(env, `ctcb_trainer_accounts?email=eq.${enc(email)}&slug=neq.${enc(slug)}&select=slug`).catch(() => [])) || [];
      if (dup.length) return json({ ok: false, error: 'dup', detail: 'هذا البريد مربوط بمدرب آخر' }, 409);
      const ex = await account(env, slug).catch(() => null);
      const row = { slug, email, active: b.active !== false };
      if (ex) await db(env, `ctcb_trainer_accounts?slug=eq.${enc(slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      else await db(env, 'ctcb_trainer_accounts', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      let mailed = null;
      if (b.invite && row.active) {
        const S = await site(env, request, ['T']); const t = (S.T || []).find((x) => x && x.s === slug);
        mailed = await sendMail(env, { to: email, kind: 'trainer-invite', subject: 'دعوة إلى بوابة المدرب - مركز الربى للتدريب وبناء القدرات', full: true, text: `${t ? (t.n || [])[0] + '،' : 'مرحباً،'}\n\nأُنشئ لك حساب في «بوابة المدرب» بموقع مركز الربى للتدريب وبناء القدرات. من خلالها تستطيع:\n• تحديث ملفك التعريفي وسيرتك ووظيفتك الحالية\n• متابعة دوراتك المعلنة ومحتواها ومواعيدها وعدد المسجلين فيها\n• الاطلاع على تقييمات المتدربين ومستحقاتك واتفاقيتك\n• تحديد أوقاتك المتاحة واقتراح برامج جديدة ومراسلة الإدارة\n\nكل تعديل ترسله يُراجَع ويُعتمد من إدارة الموقع قبل نشره.\n\nللدخول افتح الرابط التالي واكتب بريدك هذا (${email})، وسيصلك رمز دخول على البريد نفسه (لا توجد كلمة مرور):\n${PORTAL}?e=${encodeURIComponent(email)}` }).catch(() => null);
        await db(env, `ctcb_trainer_accounts?slug=eq.${enc(slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ invited_at: new Date().toISOString() }) });
      }
      return json({ ok: true, mailed });
    }
    if (m === 'DELETE') { await db(env, `ctcb_trainer_accounts?slug=eq.${enc(u.searchParams.get('slug') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
  }
  if (route === 'trainers/edits') {
    if (m === 'GET') { try { return json({ ok: true, items: (await db(env, 'ctcb_trainer_edits?select=*&order=created_at.desc&limit=300')) || [] }); } catch (e) { return json({ ok: false, error: 'off', detail: 'شغّل supabase/phase5.sql أولاً' }, 503); } }
    if (m === 'POST') {
      const b = await body(); if (!/^[0-9a-f-]{36}$/.test(b.id || '') || !['approve', 'reject'].includes(b.action)) return json({ ok: false, error: 'invalid' }, 400);
      const [e] = (await db(env, `ctcb_trainer_edits?id=eq.${b.id}&select=*`)) || [];
      if (!e || e.status !== 'pending') return json({ ok: false, error: 'state', detail: 'الطلب ليس بانتظار الاعتماد' }, 409);
      const note = clean(b.note, 800);
      if (b.action === 'approve') {
        // يمكن للإدارة تعديل القيم قبل الاعتماد
        const data = b.data && typeof b.data === 'object' ? b.data : e.data;
        if (e.kind === 'profile') {
          const S = await site(env, request, ['T']); const T = Array.isArray(S.T) ? S.T : [];
          const i = T.findIndex((x) => x && x.s === e.slug); if (i < 0) return json({ ok: false, error: 'notrainer' }, 404);
          const clean2 = {}; for (const k of Object.keys(data)) if (PROFILE[k]) clean2[k] = data[k];
          const old = T[i];
          if (clean2.s !== undefined) {
            const ns = String(clean2.s || '').toLowerCase();
            if (ns === old.s) delete clean2.s;
            else {
              if (!SLUG_RE.test(ns)) return json({ ok: false, error: 'invalid', detail: 'اسم الرابط غير صالح' }, 400);
              if (slugTaken(T, ns, old.s) && !(old.al || []).includes(ns)) return json({ ok: false, error: 'dup', detail: 'اسم الرابط صار مستخدماً لمدرب آخر' }, 409);
              clean2.s = ns; clean2.al = [...new Set([...(old.al || []), old.s])].filter((x) => x !== ns); if (!old.img && !old.ps) clean2.ps = old.s;
            }
          }
          T[i] = { ...old, ...clean2 }; await saveContent(env, 'T', T);
          if (clean2.s) { await renameTrainerData(env, old.s, clean2.s); e.slug = clean2.s; }
        } else if (e.kind === 'program') {
          const S = await site(env, request, ['PD']); const PD = S.PD && typeof S.PD === 'object' ? S.PD : {};
          const k = e.target; PD[k] = { ...(PD[k] || {}), ax: pairs(data.ax, 25), out: pairs(data.out, 25) }; await saveContent(env, 'PD', PD);
        } else if (e.kind === 'avail') {
          await db(env, `ctcb_trainer_accounts?slug=eq.${enc(e.slug)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ avail: { ...data, at: new Date().toISOString() } }) });
        }
      }
      await db(env, `ctcb_trainer_edits?id=eq.${e.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ slug: e.slug, status: b.action === 'approve' ? 'approved' : 'rejected', note, decided_at: new Date().toISOString(), decided_by: admin.email, ...(b.action === 'approve' && b.data ? { data: b.data } : {}) }) });
      const acc = await account(env, e.slug).catch(() => null);
      const KN = { profile: 'تعديل ملفك التعريفي', program: 'تعديل محتوى البرنامج', avail: 'تحديث أوقاتك المتاحة', proposal: 'اقتراحك لبرنامج جديد' };
      if (acc && acc.email) ctx.waitUntil(sendMail(env, { to: acc.email, kind: 'trainer-decision', subject: `${b.action === 'approve' ? 'اعتُمد' : 'لم يُعتمد'} ${KN[e.kind]} - مركز الربى`, text: b.action === 'approve' ? `مرحباً،\n\nاعتمدت إدارة الموقع ${KN[e.kind]}${e.kind === 'profile' || e.kind === 'program' ? ' وأصبح منشوراً في الموقع' : ''}.${note ? `\n\nملاحظة الإدارة: ${note}` : ''}\n\nبوابة المدرب: ${PORTAL}` : `مرحباً،\n\nلم تعتمد إدارة الموقع ${KN[e.kind]}.${note ? `\n\nالسبب: ${note}` : ''}\n\nيمكنك التعديل وإعادة الإرسال من بوابة المدرب: ${PORTAL}` }).catch(() => {}));
      return json({ ok: true });
    }
  }
  // المحاضرات المباشرة: حالة ربط زووم، وإنشاء اجتماع في حساب المركز، وإشعار المدرب عند التفعيل
  if (route === 'live/zoom' && m === 'GET') return json({ ok: true, zoom: zoomReady(env) });
  if (route === 'live/zoom' && m === 'POST') {
    if (!zoomReady(env)) return json({ ok: false, error: 'nozoom', detail: 'زووم غير مربوط بعد: أضف مفاتيح تطبيق زووم في Cloudflare' }, 400);
    const b = await body();
    try {
      const mt = await zoomApi(env, '/users/me/meetings', { method: 'POST', body: JSON.stringify({ topic: clean(b.topic, 190) || 'محاضرة - مركز الربى', type: 2, start_time: b.at, duration: Math.max(15, Math.min(600, +b.dur || 60)), timezone: 'Africa/Khartoum', settings: { join_before_host: false, waiting_room: true, mute_upon_entry: true, participant_video: false } }) });
      return json({ ok: true, zid: String(mt.id), join: mt.join_url || '' });
    } catch (e) { return json({ ok: false, error: 'zoom', detail: 'تعذّر إنشاء الاجتماع في زووم: ' + e.message }, 502); }
  }
  if (route === 'live/notify' && m === 'POST') {
    const b = await body(); const LV = await loadLive(env); const x = LV.items.find((y) => y && y.id === b.id); if (!x) return json({ ok: false, error: 'notfound' }, 404);
    const acc = await account(env, x.tr).catch(() => null); if (!acc || !acc.email) return json({ ok: true, mailed: false });
    const when = x.at ? new Date(x.at).toLocaleString('ar-EG-u-nu-latn', { timeZone: 'Africa/Khartoum', dateStyle: 'full', timeStyle: 'short' }) : '';
    const r = await sendMail(env, { to: acc.email, kind: 'trainer-live', subject: `فُعّل رابط محاضرتك: ${x.t || ''} - مركز الربى`, text: `مرحباً،

فعّلت إدارة المركز رابط محاضرتك «${x.t || ''}»${when ? ` (${when} بتوقيت السودان)` : ''} على ${x.plat === 'meet' ? 'Google Meet' : 'Zoom'}.

ادخل بوابة المدرب واضغط «ابدأ المحاضرة» لتدخل مشرفاً:
${PORTAL}#live` }).catch(() => null);
    return json({ ok: true, mailed: !!r });
  }
  if (route === 'trainers/rename' && m === 'POST') {
    const b = await body(), from = clean(b.from, 80), to = clean(b.to, 80);
    if (!/^[a-z0-9-]+$/.test(from) || !/^[a-z0-9-]+$/.test(to)) return json({ ok: false, error: 'invalid' }, 400);
    if (await account(env, to).catch(() => null)) return json({ ok: true, skipped: true });
    await renameTrainerData(env, from, to); return json({ ok: true });
  }
  if (route === 'trainers/msgs') {
    if (m === 'GET') { try { return json({ ok: true, items: (await db(env, 'ctcb_trainer_msgs?select=*&order=created_at.asc&limit=2000')) || [] }); } catch (e) { return json({ ok: false, error: 'off' }, 503); } }
    if (m === 'POST') {
      const b = await body(), slug = clean(b.slug, 80), text = clean(b.body, 3000);
      if (!/^[a-z0-9-]+$/.test(slug) || text.length < 2) return json({ ok: false, error: 'invalid' }, 400);
      await db(env, 'ctcb_trainer_msgs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ slug, sender: 'admin', body: text, by_email: admin.email, read_admin: true }) });
      await db(env, `ctcb_trainer_msgs?slug=eq.${enc(slug)}&sender=eq.trainer&read_admin=eq.false`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ read_admin: true }) }).catch(() => {});
      const acc = await account(env, slug).catch(() => null);
      if (acc && acc.email) ctx.waitUntil(sendMail(env, { to: acc.email, kind: 'trainer-msg', subject: 'رسالة جديدة من إدارة مركز الربى', text: `${text}\n\n— للرد افتح بوابة المدرب: ${PORTAL}` }).catch(() => {}));
      return json({ ok: true });
    }
    if (m === 'PATCH') { const slug = clean((await body()).slug, 80); await db(env, `ctcb_trainer_msgs?slug=eq.${enc(slug)}&sender=eq.trainer&read_admin=eq.false`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ read_admin: true }) }).catch(() => {}); return json({ ok: true }); }
  }
  return json({ ok: false, error: 'not found' }, 404);
}
