// المرحلة الثالثة: المكتبة الإلكترونية (الوصول والطلبات) والمسابقة الشهرية — أدوات مشتركة للموقع ولوحة التحكم
import { json, db, clean, sendMail, readToken, uploadPrivate, signedUrl , numberBooks, upload } from './_lib.js';
import { applyCoupon, winnerCerts, bookRate } from './_p4.js';

const enc = encodeURIComponent;
const uuid = (v) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const SITE = 'https://alrubactcb.com';

export async function member(env, request) {
  const sess = await readToken(env, (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!sess) return null;
  try { const [m] = (await db(env, `ctcb_members?id=eq.${sess.id}&select=id,email,name,cc,phone`)) || []; return m && m.email === sess.e ? m : null; } catch (e) { return null; }
}

// ===== المكتبة =====
export async function libData(env) {
  try { const [r] = (await db(env, 'ctcb_content?key=eq.LIB&select=data')) || []; return numberBooks((r && r.data) || {}); } catch (e) { return {}; }
}
const bookOf = (L, id) => (Array.isArray(L.books) ? L.books : []).find((b) => b && (b.id === id || b.slug === id) && b.st !== 'draft');
export async function owns(env, email, bookId) {
  try { const r = await db(env, `ctcb_orders?email=eq.${enc(email)}&item_type=eq.book&item_id=eq.${enc(bookId)}&status=eq.paid&select=id`); return !!(r && r.length); } catch (e) { return false; }
}
const FLN = { ar: 'Arabic', en: 'English', zh: 'Chinese', fr: 'French' };
const fileName = (b, v) => (String((b.t && b.t[1]) || b.slug || 'book').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'book') + (b.file2 ? '-' + (FLN[v === 2 ? b.fl2 : b.fl1] || (v === 2 ? 'v2' : 'v1')) : '') + '.pdf';

export async function libraryPublic(env, request, route) {
  const method = request.method, u = new URL(request.url);
  // رابط مؤقت لقراءة الكتاب أو تحميله بعد التحقق من الحق
  if (route === 'file' && method === 'GET') {
    const L = await libData(env), b = bookOf(L, clean(u.searchParams.get('id'), 80));
    if (!b || !b.file) return json({ ok: false, error: 'nofile' }, 404);
    // نسخة ثانية للكتاب (بلغة أخرى مثلاً): نفس الصلاحيات والسعر
    const ver = u.searchParams.get('v') === '2' && b.file2 ? 2 : 1, path = ver === 2 ? b.file2 : b.file;
    const mode = u.searchParams.get('mode') === 'download' ? 'download' : 'read';
    if (mode === 'download' && b.dl === false) return json({ ok: false, error: 'nodownload' }, 403);
    const m = await member(env, request);
    let wm = null;
    if (!b.free) {
      if (!m) return json({ ok: false, error: 'login' }, 401);
      let o = null; try { [o] = (await db(env, `ctcb_orders?email=eq.${enc(m.email)}&item_type=eq.book&item_id=eq.${enc(b.id)}&status=eq.paid&select=id,log`)) || []; } catch (e) {}
      if (!o) return json({ ok: false, error: 'buy' }, 402);
      // سجل الوصول للكتاب المدفوع (آخر 60 عملية) وعلامة مائية باسم المشتري
      const log = [...(Array.isArray(o.log) ? o.log : []), { at: new Date().toISOString(), by: 'member', act: mode }].slice(-60);
      db(env, `ctcb_orders?id=eq.${o.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ log }) }).catch(() => {});
      wm = { name: m.name || '', email: m.email, no: String(o.id).slice(0, 8).toUpperCase() };
    }
    else if ((b.access || (L.cfg && L.cfg.access) || 'public') === 'members' && !m) return json({ ok: false, error: 'login' }, 401);
    const url = await signedUrl(env, path, mode === 'download' ? 300 : 900, mode === 'download' && !wm ? fileName(b, ver) : null);
    if (!url) return json({ ok: false, error: 'server' }, 502);
    return json({ ok: true, url, wm, name: fileName(b, ver), v: ver });
  }
  // طلب شراء بالتحويل البنكي: رقم العملية + صورة الإيصال، ثم تعتمده الإدارة
  if (route === 'order' && method === 'POST') {
    const m = await member(env, request); if (!m) return json({ ok: false, error: 'login' }, 401);
    const f = await request.formData(), L = await libData(env), b = bookOf(L, clean(f.get('id'), 80));
    if (!b || b.free) return json({ ok: false, error: 'invalid' }, 400);
    let ex = []; try { ex = (await db(env, `ctcb_orders?email=eq.${enc(m.email)}&item_type=eq.book&item_id=eq.${enc(b.id)}&status=in.(pending,paid)&select=id,status`)) || []; } catch (e) { return json({ ok: false, error: 'nolib' }, 503); }
    if (ex.some((x) => x.status === 'paid')) return json({ ok: false, error: 'owned' }, 409);
    if (ex.some((x) => x.status === 'pending')) return json({ ok: false, error: 'pending' }, 409);
    const ref = clean(f.get('ref'), 80), file = f.get('receipt');
    if (!ref && (!file || typeof file === 'string')) return json({ ok: false, error: 'receipt' }, 400);
    let receipt = null;
    if (file && typeof file !== 'string') {
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[file.type];
      if (!ext || file.size > 6 * 1024 * 1024) return json({ ok: false, error: 'file' }, 400);
      const rnd = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
      receipt = await uploadPrivate(env, `orders/${new Date().toISOString().slice(0, 7)}/${rnd}.${ext}`, await file.arrayBuffer(), file.type);
    }
    const cur = (L.cfg && L.cfg.cur) || 'USD', now = new Date().toISOString();
    const cp = await applyCoupon(env, f.get('coupon'), b);
    if (!cp.ok) return json({ ok: false, error: cp.error }, 400);
    const row = { member_id: m.id, email: m.email, name: m.name, item_type: 'book', item_id: b.id, title: (b.t || [])[0] || b.id, amount: cp.price, currency: cur, method: 'bank', status: 'pending', receipt, ref, note: clean(f.get('note'), 500), log: [{ at: now, by: 'member', act: 'created' }] };
    if (cp.code) Object.assign(row, { coupon: cp.code, discount: cp.discount, list_price: +b.price || 0 });
    let o; try { [o] = await db(env, 'ctcb_orders', { method: 'POST', body: JSON.stringify(row) }); }
    catch (e) { if (!cp.code) throw e; delete row.coupon; delete row.discount; delete row.list_price; row.note = `[كوبون ${cp.code}: خصم ${cp.discount}] ` + (row.note || ''); [o] = await db(env, 'ctcb_orders', { method: 'POST', body: JSON.stringify(row) }); }
    await sendMail(env, { kind: 'order-in', subject: `طلب شراء كتاب بانتظار الاعتماد - ${m.name}`, text: `طلب ${m.name} (${m.email}) شراء الكتاب «${(b.t || [])[0]}» بمبلغ ${cp.price} ${cur} عبر التحويل البنكي.${cp.code ? ` (كوبون ${cp.code}، خصم ${cp.discount})` : ''}\nرقم العملية: ${ref || '-'}\n${receipt ? 'أُرفق الإيصال.' : ''}\n\nللاعتماد: لوحة التحكم ← المكتبة الإلكترونية ← الطلبات والمدفوعات` });
    await sendMail(env, { to: m.email, kind: 'order-ack', subject: `استلمنا طلبك لكتاب «${(b.t || [])[0]}» - مركز الربى`, text: `${m.name}،\n\nاستلمنا طلب شراء الكتاب «${(b.t || [])[0]}» وإثبات التحويل. سنراجع التحويل ونفعّل الكتاب في حسابك خلال يوم عمل، ويصلك بريد عند التفعيل.\n\nرقم الطلب: ${String(o.id).slice(0, 8).toUpperCase()}\nالمبلغ: ${cp.price} ${cur}` });
    return json({ ok: true, id: o.id });
  }
  if (route === 'rate') return bookRate(env, request);
  if (route === 'coupon' && method === 'GET') {
    const L = await libData(env), b = bookOf(L, clean(u.searchParams.get('id'), 80));
    if (!b || b.free) return json({ ok: false, error: 'invalid' }, 400);
    const cp = await applyCoupon(env, u.searchParams.get('code'), b);
    return json(cp.ok ? { ok: true, price: cp.price, discount: cp.discount } : cp, cp.ok ? 200 : 400);
  }
  if (route === 'my' && method === 'GET') {
    const m = await member(env, request); if (!m) return json({ ok: false, error: 'login' }, 401);
    try { return json({ ok: true, items: (await db(env, `ctcb_orders?email=eq.${enc(m.email)}&select=id,item_type,item_id,title,amount,currency,status,created_at,paid_at,note&order=created_at.desc`)) || [] }); }
    catch (e) { return json({ ok: true, items: [] }); }
  }
  return json({ ok: false, error: 'not found' }, 404);
}

const ORDST = { paid: 'مدفوع ومفعّل', rejected: 'مرفوض', refunded: 'مسترد', cancelled: 'ملغى', pending: 'بانتظار الاعتماد' };
export async function ordersAdmin(env, admin, request, body) {
  const m = request.method, u = new URL(request.url);
  if (m === 'GET') {
    let items; try { items = (await db(env, 'ctcb_orders?select=*&order=created_at.desc&limit=5000')) || []; } catch (e) { return json({ ok: false, error: 'nolib' }, 503); }
    // روابط مؤقتة لإيصالات التحويل (المخزن خاص)
    for (const o of items) if (o.receipt) o.receiptUrl = await signedUrl(env, o.receipt, 1800);
    return json({ ok: true, items });
  }
  if (m === 'PATCH') {
    const b = await body(); if (!uuid(b.id) || !ORDST[b.status]) return json({ ok: false, error: 'invalid' }, 400);
    const [o] = (await db(env, `ctcb_orders?id=eq.${b.id}&select=*`)) || []; if (!o) return json({ ok: false, error: 'not found' }, 404);
    const now = new Date().toISOString(), note = clean(b.note, 600);
    const up = { status: b.status, updated_at: now, log: [...(o.log || []), { at: now, by: admin.email, act: b.status, msg: note }], ...(b.status === 'paid' ? { paid_at: now } : {}), ...(note ? { note } : {}) };
    await db(env, `ctcb_orders?id=eq.${o.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(up) });
    let mailed = null;
    if (b.mail !== false && ['paid', 'rejected', 'refunded'].includes(b.status)) {
      const L = await libData(env), bk = bookOf(L, o.item_id), link = `${SITE}/library/book/${bk ? bk.slug || bk.id : ''}`;
      const txt = b.status === 'paid' ? `تم تأكيد التحويل وتفعيل الكتاب «${o.title}» في حسابك. يمكنك قراءته وتحميله الآن من صفحته على الموقع (بعد الدخول إلى حسابك بنفس البريد):\n${link}` : b.status === 'rejected' ? `تعذّر تأكيد التحويل الخاص بطلب الكتاب «${o.title}».${note ? `\nالسبب: ${note}` : ''}\nيمكنك التواصل معنا أو إرسال طلب جديد بإثبات صحيح.` : `تم رد مبلغ طلب الكتاب «${o.title}».${note ? `\n${note}` : ''}`;
      mailed = await sendMail(env, { to: o.email, kind: 'order', subject: b.status === 'paid' ? `تم تفعيل كتاب «${o.title}» - مركز الربى` : `بخصوص طلب الكتاب «${o.title}» - مركز الربى`, text: `${o.name || ''}،\n\n${txt}\n\nرقم الطلب: ${String(o.id).slice(0, 8).toUpperCase()}` });
    }
    return json({ ok: true, mailed });
  }
  if (m === 'POST') {
    // منح كتاب يدوياً (هدية أو دفع نقدي) بإنشاء طلب مدفوع
    const b = await body(); const L = await libData(env), bk = bookOf(L, clean(b.book, 80)), email = String(b.email || '').trim().toLowerCase();
    if (!bk || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ ok: false, error: 'invalid' }, 400);
    const now = new Date().toISOString();
    await db(env, 'ctcb_orders', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ email, name: clean(b.name, 120), item_type: 'book', item_id: bk.id, title: (bk.t || [])[0], amount: +b.amount || 0, currency: (L.cfg && L.cfg.cur) || 'USD', method: clean(b.method, 20) || 'manual', status: 'paid', paid_at: now, note: clean(b.note, 300), log: [{ at: now, by: admin.email, act: 'grant' }] }) });
    return json({ ok: true });
  }
  return json({ ok: false, error: 'not found' }, 404);
}

// ===== المسابقة الشهرية =====
const norm = (s) => String(s ?? '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, '');
const nowIso = () => new Date().toISOString();
const pubQ = (q) => ({ id: q.id, type: q.type, t: q.t, img: q.img || '', o: q.type === 'text' ? [] : q.o, pts: q.pts || 1 });
const shortName = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).join(' ');
export function gradeEntry(c, answers) {
  let score = 0, total = 0, pending = 0; const res = {};
  for (const q of c.questions || []) {
    const pts = +q.pts || 1; total += pts; const a = answers && answers[q.id];
    let ok = null;
    if (q.type === 'ms') { const g = [...new Set((Array.isArray(a) ? a : []).map(Number))].sort(); const r = [...(q.a || [])].sort(); ok = g.length === r.length && g.every((v, i) => v === r[i]); }
    else if (q.type === 'mc' || q.type === 'tf') ok = a !== undefined && a !== null && a !== '' && Number(a) === Number(q.a);
    else if (q.type === 'text') { const acc = (Array.isArray(q.acc) ? q.acc : []).map(norm).filter(Boolean); if (acc.length) ok = acc.includes(norm(a)); else pending++; }
    if (ok) score += pts; res[q.id] = ok;
  }
  return { score, total, pending, res };
}
async function contestById(env, id) { const [c] = (await db(env, `ctcb_contests?id=eq.${enc(id)}&select=*`)) || []; return c; }
export async function contestPublic(env, request, route) {
  const method = request.method, now = nowIso();
  if (route === '' && method === 'GET') {
    let rows; try { rows = (await db(env, `ctcb_contests?status=eq.published&start_at=lte.${enc(now)}&select=id,title,intro,rules,prize,img,start_at,end_at,announce_at,questions,settings,winners&order=start_at.desc&limit=24`)) || []; } catch (e) { return json({ ok: true, active: null, past: [], off: true }); }
    const act = rows.find((c) => c.end_at > now);
    const m = await member(env, request);
    let mine = null;
    if (m && act) { try { const [e] = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(act.id)}&email=eq.${enc(m.email)}&select=started_at,submitted_at,score,total,manual`)) || []; mine = e || null; } catch (e) {} }
    const strip = (c) => ({ id: c.id, title: c.title, intro: c.intro, rules: c.rules, prize: c.prize, img: c.img, start_at: c.start_at, end_at: c.end_at, announce_at: c.announce_at, n: (c.questions || []).length, limit: (c.settings || {}).limit || 0, fbReq: !!(c.settings || {}).fbReq, proofReq: !!(c.settings || {}).proofReq });
    const past = rows.filter((c) => c.end_at <= now).map((c) => ({ ...strip(c), winners: c.announce_at <= now && Array.isArray(c.winners) ? c.winners.map((w) => ({ rank: w.rank, name: shortName(w.name), score: w.score, total: w.total })) : null }));
    const showScore = mine && mine.submitted_at && act && (act.settings || {}).showScore;
    return json({ ok: true, now, active: act ? { ...strip(act), mine: mine ? { started: !!mine.started_at && !(mine.manual && mine.manual.pre && !mine.manual.begun), submitted: !!mine.submitted_at, shared: !!(mine.manual && mine.manual.share && mine.manual.share.clicked_at), proof: !!(mine.manual && mine.manual.share && mine.manual.share.img), ...(showScore ? { score: mine.score, total: mine.total } : {}) } : null } : null, past });
  }
  if (route === 'start' && method === 'POST') {
    const m = await member(env, request); if (!m) return json({ ok: false, error: 'login' }, 401);
    let b = {}; try { b = await request.json(); } catch (e) {}
    const c = await contestById(env, clean(b.id, 60).toLowerCase());
    if (!c || c.status !== 'published' || c.start_at > now || c.end_at <= now) return json({ ok: false, error: 'closed' }, 403);
    let [e] = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&email=eq.${enc(m.email)}&select=*`)) || [];
    if (e && e.submitted_at) return json({ ok: false, error: 'done' }, 409);
    if ((c.settings || {}).fbReq && !(e && e.manual && e.manual.share && e.manual.share.clicked_at)) return json({ ok: false, error: 'share' }, 403);
    if (e && e.manual && e.manual.pre && !e.manual.begun) { const man = { ...e.manual, begun: true }; await db(env, `ctcb_contest_entries?id=eq.${e.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ started_at: now, manual: man }) }); e = { ...e, started_at: now, manual: man }; }
    if (!e) { try { [e] = await db(env, 'ctcb_contest_entries', { method: 'POST', body: JSON.stringify({ contest_id: c.id, member_id: m.id, email: m.email, name: m.name, started_at: now }) }); } catch (x) { [e] = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&email=eq.${enc(m.email)}&select=*`)) || []; } }
    let qs = (c.questions || []).map(pubQ);
    if ((c.settings || {}).shuffle) { const seed = [...String(e.id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7); qs = qs.map((q, i) => [q, (seed * (i + 13) * 2654435761) % 4294967296]).sort((a, b) => a[1] - b[1]).map((x) => x[0]); }
    const lim = +(c.settings || {}).limit || 0;
    return json({ ok: true, started_at: e.started_at, deadline: lim ? new Date(Math.min(new Date(e.started_at).getTime() + lim * 60e3, new Date(c.end_at).getTime())).toISOString() : c.end_at, qs });
  }
  if (route === 'submit' && method === 'POST') {
    const m = await member(env, request); if (!m) return json({ ok: false, error: 'login' }, 401);
    let b = {}; try { b = await request.json(); } catch (e) {}
    const c = await contestById(env, clean(b.id, 60).toLowerCase());
    if (!c || c.status !== 'published') return json({ ok: false, error: 'closed' }, 403);
    const [e] = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&email=eq.${enc(m.email)}&select=*`)) || [];
    if (!e) return json({ ok: false, error: 'start' }, 409);
    if (e.submitted_at) return json({ ok: false, error: 'done' }, 409);
    const lim = +(c.settings || {}).limit || 0, t0 = new Date(e.started_at).getTime(), tNow = Date.now();
    const late = tNow > new Date(c.end_at).getTime() + 60e3 || (lim && tNow > t0 + lim * 60e3 + 60e3);
    if (late) return json({ ok: false, error: 'late' }, 403);
    const answers = {}; const A = b.answers && typeof b.answers === 'object' ? b.answers : {};
    for (const q of c.questions || []) { const v = A[q.id]; answers[q.id] = q.type === 'text' ? clean(v, 500) : q.type === 'ms' ? (Array.isArray(v) ? v.map(Number).slice(0, 10) : []) : (v === undefined || v === null || v === '' ? null : Number(v)); }
    const g = gradeEntry(c, answers);
    await db(env, `ctcb_contest_entries?id=eq.${e.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ answers, score: g.score, total: g.total, submitted_at: new Date(tNow).toISOString(), duration_ms: tNow - t0 }) });
    return json({ ok: true, ...((c.settings || {}).showScore ? { score: g.score, total: g.total, pending: g.pending } : {}) });
  }
  // تسجيل الضغط على «مشاركة على فيسبوك» (شرط قبل البدء إذا فُعّل)
  if (route === 'share' && method === 'POST') {
    const m = await member(env, request); if (!m) return json({ ok: false, error: 'login' }, 401);
    let b = {}; try { b = await request.json(); } catch (e) {}
    const c = await contestById(env, clean(b.id, 60).toLowerCase());
    if (!c || c.status !== 'published' || c.start_at > now || c.end_at <= now) return json({ ok: false, error: 'closed' }, 403);
    let [e] = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&email=eq.${enc(m.email)}&select=id,manual`)) || [];
    if (!e) { try { [e] = await db(env, 'ctcb_contest_entries', { method: 'POST', body: JSON.stringify({ contest_id: c.id, member_id: m.id, email: m.email, name: m.name, started_at: now, manual: { pre: true, share: { clicked_at: now } } }) }); return json({ ok: true }); } catch (x) { [e] = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&email=eq.${enc(m.email)}&select=id,manual`)) || []; } }
    if (!e) return json({ ok: false, error: 'store' }, 500);
    const man = e.manual || {};
    if (!(man.share && man.share.clicked_at)) await db(env, `ctcb_contest_entries?id=eq.${e.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ manual: { ...man, share: { ...(man.share || {}), clicked_at: now } } }) });
    return json({ ok: true });
  }
  // إرفاق صورة منشور المشاركة على فيسبوك (ورابطه اختيارياً) — تُحفظ في المخزن الخاص ولا تظهر إلا للإدارة
  if (route === 'proof' && method === 'POST') {
    const m = await member(env, request); if (!m) return json({ ok: false, error: 'login' }, 401);
    const f = await request.formData().catch(() => null); if (!f) return json({ ok: false, error: 'invalid' }, 400);
    const c = await contestById(env, clean(f.get('id'), 60).toLowerCase());
    if (!c || c.status !== 'published' || c.start_at > now || c.announce_at <= now) return json({ ok: false, error: 'closed' }, 403);
    const [e] = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&email=eq.${enc(m.email)}&select=id,manual`)) || [];
    if (!e) return json({ ok: false, error: 'start' }, 409);
    const file = f.get('file'), link = clean(f.get('link'), 400);
    if (link && !/^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.watch)\/\S*$/i.test(link)) return json({ ok: false, error: 'link' }, 400);
    const man = e.manual || {}, sh = { ...(man.share || {}) };
    if (file && typeof file !== 'string' && file.size) {
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
      if (!ext || file.size > 5 * 1024 * 1024) return json({ ok: false, error: 'file' }, 400);
      const rnd = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
      const path = `contest/${c.id}/${rnd}.${ext}`, buf = await file.arrayBuffer();
      try { sh.img = await uploadPrivate(env, path, buf, file.type); } catch (x) { sh.img = await upload(env, `contest-proof/${rnd}.${ext}`, buf, file.type); }
    } else if (!sh.img && !link) return json({ ok: false, error: 'file' }, 400);
    if (link) sh.link = link;
    sh.at = now; if (!sh.clicked_at) sh.clicked_at = now;
    await db(env, `ctcb_contest_entries?id=eq.${e.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ manual: { ...man, share: sh } }) });
    return json({ ok: true });
  }
  return json({ ok: false, error: 'not found' }, 404);
}

// ترتيب المشاركين: الأعلى درجة، ثم الأقل زمناً، ثم الأسبق تسليماً؛ وعند التعادل التام قرعة موثّقة بقيمة ثابتة
export function rankEntries(c, entries) {
  const pr = !!(c.settings || {}).proofReq;
  const L = entries.filter((e) => e.submitted_at && !e.flagged && (!pr || (e.manual && e.manual.share && e.manual.share.img))).map((e) => ({ ...e, final: (+e.score || 0) + (e.manual && +e.manual.add ? +e.manual.add : 0) }));
  const seed = (s) => [...String(c.id + '|' + s)].reduce((a, ch) => (a * 33 + ch.charCodeAt(0)) >>> 0, 5381);
  L.sort((a, b) => b.final - a.final || (+a.duration_ms || 0) - (+b.duration_ms || 0) || String(a.submitted_at).localeCompare(String(b.submitted_at)) || seed(a.email) - seed(b.email));
  return L.map((e, i) => ({ rank: i + 1, name: e.name, email: e.email, score: e.final, total: +e.total || 0, duration_ms: +e.duration_ms || 0, submitted_at: e.submitted_at, tie: i > 0 && L[i - 1].final === e.final }));
}
const cleanContestQ = (q) => {
  if (!q || typeof q !== 'object') return null;
  const type = ['mc', 'tf', 'ms', 'text'].includes(q.type) ? q.type : 'mc';
  const t = [clean((q.t || [])[0], 800), clean((q.t || [])[1], 800)]; if (!t[0] && !t[1]) return null; if (!t[0]) t[0] = t[1]; if (!t[1]) t[1] = t[0];
  const img = /^https:\/\/[^\s"'<>]+$/.test(q.img || '') ? String(q.img).slice(0, 500) : '';
  const pts = Math.min(100, Math.max(1, parseInt(q.pts, 10) || 1));
  const id = /^[a-z0-9]{4,12}$/.test(q.id || '') ? q.id : Math.random().toString(36).slice(2, 10);
  if (type === 'text') return { id, type, t, img, pts, o: [], acc: (Array.isArray(q.acc) ? q.acc : String(q.acc || '').split('\n')).map((x) => clean(x, 200)).filter(Boolean).slice(0, 20) };
  const o = type === 'tf' ? [['صح', 'True'], ['خطأ', 'False']] : (Array.isArray(q.o) ? q.o : []).slice(0, 8).map((x) => [clean(x[0], 300), clean(x[1], 300) || clean(x[0], 300)]).filter((x) => x[0]);
  if (o.length < 2) return null;
  if (type === 'ms') { const a = [...new Set((Array.isArray(q.a) ? q.a : []).map(Number).filter((x) => x >= 0 && x < o.length))]; return a.length ? { id, type, t, img, pts, o, a } : null; }
  const a = Number(q.a); return a >= 0 && a < o.length ? { id, type, t, img, pts, o, a } : null;
};
const pair = (v, n) => { const a = Array.isArray(v) ? v : ['', '']; return [clean(a[0], n), clean(a[1], n) || clean(a[0], n)]; };
export async function contestsAdmin(env, admin, request, route, body) {
  const m = request.method, u = new URL(request.url);
  if (route === 'contests') {
    if (m === 'GET') { try { return json({ ok: true, items: (await db(env, 'ctcb_contests?select=*&order=start_at.desc')) || [] }); } catch (e) { return json({ ok: false, error: 'nocontest' }, 503); } }
    if (m === 'PUT') {
      const b = await body(); const id = String(b.id || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
      const d = (v) => { const x = new Date(v); return isNaN(x) ? null : x.toISOString(); };
      const row = { id, title: pair(b.title, 200), intro: pair(b.intro, 3000), rules: pair(b.rules, 4000), prize: pair(b.prize, 500), img: /^https:\/\/[^\s"'<>]+$/.test(b.img || '') ? b.img : null, start_at: d(b.start_at), end_at: d(b.end_at), announce_at: d(b.announce_at), questions: (Array.isArray(b.questions) ? b.questions : []).slice(0, 100).map(cleanContestQ).filter(Boolean), settings: { winners: Math.min(10, Math.max(1, parseInt((b.settings || {}).winners, 10) || 1)), limit: Math.min(600, Math.max(0, parseInt((b.settings || {}).limit, 10) || 0)), shuffle: !!(b.settings || {}).shuffle, showScore: !!(b.settings || {}).showScore, fbReq: !!(b.settings || {}).fbReq, proofReq: !!(b.settings || {}).proofReq }, status: b.status === 'published' ? 'published' : 'draft', updated_at: nowIso() };
      if (!id || !row.title[0] || !row.start_at || !row.end_at || !row.announce_at) return json({ ok: false, error: 'invalid', detail: 'أدخل العنوان وتواريخ البداية والنهاية وإعلان النتائج' }, 400);
      if (row.end_at <= row.start_at || row.announce_at < row.end_at) return json({ ok: false, error: 'invalid', detail: 'النهاية بعد البداية، وإعلان النتائج بعد النهاية' }, 400);
      if (row.status === 'published' && !row.questions.length) return json({ ok: false, error: 'invalid', detail: 'أضف سؤالاً واحداً على الأقل قبل النشر' }, 400);
      if (b.old && b.old !== id) await db(env, `ctcb_contests?id=eq.${enc(b.old)}`, { method: 'DELETE' }).catch(() => {});
      await db(env, 'ctcb_contests', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
      return json({ ok: true, id });
    }
    if (m === 'DELETE') { await db(env, `ctcb_contests?id=eq.${enc(u.searchParams.get('id') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
  }
  if (route === 'contest-entries') {
    const cid = clean(u.searchParams.get('contest') || '', 60);
    if (m === 'GET') {
      const c = await contestById(env, cid); if (!c) return json({ ok: false, error: 'not found' }, 404);
      const entries = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(cid)}&select=*&order=submitted_at.asc`)) || [];
      const shown = await Promise.all(entries.map(async (e) => { const im = e.manual && e.manual.share && e.manual.share.img; if (!im || /^https:/.test(im)) return { ...e, proofUrl: im || '' }; return { ...e, proofUrl: (await signedUrl(env, im, 3600).catch(() => null)) || '' }; }));
      return json({ ok: true, contest: c, entries: shown, ranking: rankEntries(c, entries) });
    }
    if (m === 'PATCH') {
      const b = await body(); if (!uuid(b.id)) return json({ ok: false, error: 'invalid' }, 400);
      const up = {}; if (b.flagged !== undefined) up.flagged = !!b.flagged;
      if (b.add !== undefined) { const [cur] = (await db(env, `ctcb_contest_entries?id=eq.${b.id}&select=manual`)) || []; const keep = (cur && cur.manual) || {}; up.manual = { ...keep, add: Math.max(-1000, Math.min(1000, +b.add || 0)), by: admin.email, at: nowIso(), note: clean(b.note, 300) }; }
      await db(env, `ctcb_contest_entries?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(up) });
      return json({ ok: true });
    }
    if (m === 'POST') {
      // اعتماد الفائزين وفق الترتيب، أو قائمة يحددها المسؤول
      const b = await body(); const c = await contestById(env, clean(b.contest, 60)); if (!c) return json({ ok: false, error: 'not found' }, 404);
      const entries = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&select=*`)) || [];
      const rk = rankEntries(c, entries);
      const pick = Array.isArray(b.emails) && b.emails.length ? b.emails.map((e) => rk.find((x) => x.email === e)).filter(Boolean) : rk.slice(0, (c.settings || {}).winners || 1);
      const prev = Array.isArray(c.winners) ? c.winners : [];
      let winners = pick.map((x, i) => { const p = prev.find((w) => w.email === x.email && w.rank === i + 1); return { rank: i + 1, name: x.name, email: x.email, score: x.score, total: x.total, duration_ms: x.duration_ms, ...(p && p.cert ? { cert: p.cert } : {}) }; });
      if (b.certs !== false) winners = await winnerCerts(env, c, winners).catch(() => winners);
      await db(env, `ctcb_contests?id=eq.${enc(c.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ winners, updated_at: nowIso() }) });
      if (b.notify) for (const w of winners) await sendMail(env, { to: w.email, kind: 'contest', subject: `مبروك! فزت في ${(c.title || [])[0] || 'المسابقة الشهرية'} - مركز الربى`, text: `${w.name}،\n\nيسعدنا إبلاغك بفوزك بالمركز ${w.rank} في «${(c.title || [])[0]}» بدرجة ${w.score} من ${w.total}.${(c.prize || [])[0] ? `\nالجائزة: ${c.prize[0]}` : ''}${w.cert ? `\n\nشهادة الشكر والتقدير الخاصة بفوزك (رقم التحقق ${w.cert}):\nhttps://alrubactcb.com/c/${w.cert}` : ''}\n\nسيتواصل معك فريق المركز لترتيب استلام الجائزة.` }).catch(() => {});
      return json({ ok: true, winners });
    }
  }
  return json({ ok: false, error: 'not found' }, 404);
}
