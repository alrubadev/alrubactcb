// التحسينات بعد المرحلة الثالثة: الإحصاءات، سجل الأخطاء، تنبيهات المنح وإشعارات المسابقة، شهادات الفائزين، تقييم الكتب، الكوبونات
import { json, db, clean, sendBatch } from './_lib.js';
import { member, libData } from './_p3.js';

const enc = encodeURIComponent, SITE = 'https://alrubactcb.com';
const today = () => new Date().toISOString().slice(0, 10);
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|headless|lighthouse/i;

// ===== الإحصاءات: عدّادات يومية مجمّعة بلا أي بيانات شخصية =====
export async function bump(env, keys) {
  const K = [...new Set(keys.filter(Boolean).map((k) => String(k).slice(0, 120)))];
  if (!K.length) return;
  await db(env, 'rpc/ctcb_bump', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ d: today(), keys: K }) });
}
const normPath = (p) => {
  p = String(p || '/').split(/[?#]/)[0].slice(0, 100);
  if (/^\/(library\/book|works\/item|scholarships|study-abroad|library|works|contest|blog|program|trainer)(\/|$)/.test(p)) return p.replace(/\/+$/, '') || '/';
  return '/';
};
export async function track(ctx) {
  const { request, env } = ctx;
  let b = {}; try { b = await request.json(); } catch (e) {}
  if (BOT.test(request.headers.get('user-agent') || '')) return json({ ok: true });
  const keys = [];
  const ev = clean(b.e, 30);
  if (!ev || ev === 'pv') {
    const p = /^#[a-z0-9-]+$/.test(b.h || '') ? '#' + String(b.h).slice(1, 60) : normPath(b.p);
    keys.push('pv', 'p:' + p);
    if (b.s) { keys.push('ss', 'dev:' + (b.d === 'm' ? 'm' : 'd'), 'lang:' + (['ar', 'en', 'zh'].includes(b.l) ? b.l : 'ar')); let host = ''; try { host = b.r ? new URL(b.r).hostname.replace(/^www\./, '') : ''; } catch (e) {} if (host && !/alrubactcb\.com$/.test(host)) keys.push('ref:' + host.slice(0, 60)); else if (!host) keys.push('ref:-'); }
  } else if (/^[a-z_]{2,30}$/.test(ev)) {
    keys.push('ev:' + ev); const x = clean(b.x, 80); if (x && /^[\w-]+$/.test(x)) keys.push('ev:' + ev + ':' + x);
  }
  ctx.waitUntil(bump(env, keys).catch(() => {}));
  return json({ ok: true });
}
export async function clientErr(ctx) {
  const { request, env } = ctx;
  let b = {}; try { b = await request.json(); } catch (e) {}
  if (BOT.test(request.headers.get('user-agent') || '')) return json({ ok: true });
  const msg = clean(b.m, 1200); if (!msg || /ResizeObserver|Script error|extension:\/\//i.test(msg)) return json({ ok: true });
  ctx.waitUntil(db(env, 'ctcb_errors', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ src: 'browser', path: clean(b.p, 200), method: '', status: 0, msg: msg + (b.s ? '\n' + clean(b.s, 600) : ''), ua: String(request.headers.get('user-agent') || '').slice(0, 200) }) }).catch(() => {}));
  return json({ ok: true });
}

// ===== تنبيهات المنح: «نبّهني قبل الإغلاق» =====
export async function watchRoute(env, request) {
  const m = await member(env, request); if (!m) return json({ ok: false, error: 'login' }, 401);
  if (request.method === 'GET') { try { return json({ ok: true, items: (await db(env, `ctcb_watch?email=eq.${enc(m.email)}&select=target,title,deadline,notified`)) || [] }); } catch (e) { return json({ ok: true, items: [], off: true }); } }
  let b = {}; try { b = await request.json(); } catch (e) {}
  const target = clean(b.target, 160), title = clean(b.title, 200), dl = /^\d{4}-\d{2}-\d{2}$/.test(b.dl || '') ? b.dl : null;
  if (!target) return json({ ok: false, error: 'invalid' }, 400);
  if (request.method === 'DELETE') { await db(env, `ctcb_watch?email=eq.${enc(m.email)}&kind=eq.sch&target=eq.${enc(target)}`, { method: 'DELETE' }); return json({ ok: true }); }
  try { await db(env, 'ctcb_watch', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ member_id: m.id, email: m.email, kind: 'sch', target, title, deadline: dl, notified: false }) }); }
  catch (e) { return json({ ok: false, error: 'off' }, 503); }
  return json({ ok: true });
}

// ===== مهام دورية خفيفة: تعمل مرة كل ساعة على الأكثر (من التذكيرات، أو فتح لوحة التحكم، أو زيارة صفحة المسابقة) =====
export async function hourly(env) {
  try {
    const since = new Date(Date.now() - 3600e3).toISOString();
    const r = await db(env, `ctcb_hits?key=eq.job:hourly&at=gt.${enc(since)}&select=at&limit=1`);
    if (r && r.length) return { skipped: true };
    await db(env, 'ctcb_hits', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ key: 'job:hourly' }) });
  } catch (e) { return { skipped: 'off' }; }
  const out = {};
  out.watch = await watchAlerts(env).catch((e) => String(e));
  out.contest = await contestMails(env).catch((e) => String(e));
  return out;
}
async function watchAlerts(env) {
  const lim = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const L = (await db(env, `ctcb_watch?notified=eq.false&deadline=lte.${lim}&deadline=gte.${today()}&select=id,email,title,deadline,target&limit=200`)) || [];
  if (!L.length) return 0;
  const mails = L.map((w) => ({ to: w.email, kind: 'watch', subject: `تذكير: يقترب موعد إغلاق ${w.title || 'المنحة'} - مركز الربى`, text: `مرحباً،\n\nطلبت تذكيرك قبل إغلاق التقديم على «${w.title}».\nآخر موعد للتقديم: ${w.deadline}\n\nراجع الشروط والتقديم من صفحة المنحة:\n${SITE}/scholarships\n\nإذا احتجت مساعدة في تجهيز ملفك، اطلبها من نموذج «اطلب مساعدتنا في التقديم» في الصفحة نفسها.` }));
  const sent = await sendBatch(env, mails);
  for (const w of L.slice(0, sent)) await db(env, `ctcb_watch?id=eq.${w.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ notified: true }) }).catch(() => {});
  return sent;
}
// بريد للأعضاء المشتركين عند فتح المسابقة، وللمشاركين عند إعلان النتائج (مرة واحدة لكل منهما)
async function contestMails(env) {
  const now = new Date().toISOString(); let n = 0;
  const C = (await db(env, `ctcb_contests?status=eq.published&start_at=lte.${enc(now)}&select=id,title,prize,end_at,announce_at,settings,winners`).catch(() => [])) || [];
  for (const c of C) {
    const st = c.settings || {}, T = (c.title || [])[0] || 'المسابقة الشهرية';
    if (c.end_at > now && !st.mOpen) {
      await db(env, `ctcb_contests?id=eq.${enc(c.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ settings: { ...st, mOpen: now } }) });
      const mem = (await db(env, 'ctcb_members?verified=eq.true&subscribed=eq.true&select=email,name').catch(() => [])) || [];
      n += await sendBatch(env, mem.map((x) => ({ to: x.email, kind: 'contest-open', subject: `بدأت ${T} - شارك الآن | مركز الربى`, text: `${x.name || ''}،\n\nبدأت «${T}» في موقع مركز الربى.${(c.prize || [])[0] ? `\nالجائزة: ${c.prize[0]}` : ''}\nآخر موعد للمشاركة: ${String(c.end_at).slice(0, 10)}\n\nشارك من هنا:\n${SITE}/contest\n\nلإيقاف رسائل الجديد عدّل اشتراكك من «حسابي» في الموقع.` })));
    }
    if (c.announce_at <= now && Array.isArray(c.winners) && c.winners.length && !st.mRes) {
      await db(env, `ctcb_contests?id=eq.${enc(c.id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ settings: { ...st, mRes: now } }) });
      const E = (await db(env, `ctcb_contest_entries?contest_id=eq.${enc(c.id)}&select=email,name,submitted_at`).catch(() => [])) || [];
      const W = new Set(c.winners.map((w) => w.email));
      n += await sendBatch(env, E.filter((e) => e.submitted_at && !W.has(e.email)).map((e) => ({ to: e.email, kind: 'contest-res', subject: `أُعلنت نتائج ${T} - مركز الربى`, text: `${e.name || ''}،\n\nشكراً لمشاركتك في «${T}». أُعلنت النتائج وأسماء الفائزين على صفحة المسابقة:\n${SITE}/contest\n\nنلقاك في مسابقة الشهر القادم.` })));
    }
  }
  return n;
}

// ===== شهادة شكر وتقدير لفائزي المسابقة (تُتحقق بنفس نظام الشهادات) =====
const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const ORDE = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export async function winnerCerts(env, c, winners) {
  const y = new Date().getFullYear();
  const rows = (await db(env, `ctcb_certs?code=like.ARC-CT-${y}-*&select=code`).catch(() => [])) || [];
  let mx = 0; for (const r of rows) { const m = /^ARC-CT-\d{4}-(\d+)$/.exec(r.code || ''); if (m) mx = Math.max(mx, +m[1]); }
  const T = (c.title || [])[0] || 'المسابقة الشهرية', TE = (c.title || [])[1] || 'Monthly contest';
  for (const w of winners) {
    if (w.cert) continue;
    const meta = { k: 'cr', ct: 'ta', lang: 'bi', pe: TE, ld: `تقديراً لفوزه بالمركز ${ORD[w.rank - 1] || w.rank} في`, lde: `in recognition of winning ${ORDE[w.rank - 1] || '#' + w.rank} place in` };
    for (let k = 1; k <= 5; k++) {
      const code = `ARC-CT-${y}-${String(++mx).padStart(4, '0')}`;
      try {
        await db(env, 'ctcb_certs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code, name: clean(w.name || w.email, 160), program: clean(T, 200), duration: `المركز ${ORD[w.rank - 1] || w.rank} · ${w.score} من ${w.total}`, issued: today(), email: w.email, note: `فائز في المسابقة الشهرية (${c.id})\n@@${JSON.stringify(meta)}` }) });
        w.cert = code; break;
      } catch (e) { /* رقم مكرر */ }
    }
  }
  return winners;
}

// ===== تقييم الكتب =====
export async function bookRate(env, request) {
  const m = await member(env, request);
  const L = await libData(env), books = (L.books || []).filter((b) => b && b.st !== 'draft');
  if (request.method === 'GET') {
    let R = []; try { R = (await db(env, 'ctcb_ratings?kind=eq.book&status=eq.visible&select=target,stars')) || []; } catch (e) {}
    const agg = {}; for (const r of R) { const a = (agg[r.target] = agg[r.target] || { s: 0, n: 0 }); a.s += r.stars; a.n++; }
    const out = {}; for (const [k, v] of Object.entries(agg)) out[k] = { avg: Math.round((v.s / v.n) * 10) / 10, n: v.n };
    let top = []; try { const since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10); const S = (await db(env, `ctcb_stats?day=gte.${since}&key=like.ev:book_read:*&select=key,n`)) || []; const t = {}; for (const s of S) { const id = s.key.slice(13); t[id] = (t[id] || 0) + s.n; } top = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ id, n })); } catch (e) {}
    // عدد مرات القراءة والتحميل لكل كتاب منذ البداية (من سجل الإحصاءات)
    const counts = {}; try { for (let off = 0; off < 100000; off += 1000) { const S = (await db(env, `ctcb_stats?or=(key.like.ev:book_read:*,key.like.ev:book_dl:*)&select=key,n&limit=1000&offset=${off}`)) || []; for (const s of S) { const dl = s.key.startsWith('ev:book_dl:'), id = s.key.slice(dl ? 11 : 13); const c = (counts[id] = counts[id] || [0, 0]); c[dl ? 1 : 0] += s.n || 0; } if (S.length < 1000) break; } } catch (e) {}
    let mine = []; if (m) { try { mine = ((await db(env, `ctcb_ratings?kind=eq.book&email=eq.${enc(m.email)}&select=target,stars`)) || []); } catch (e) {} }
    return json({ ok: true, ratings: out, top, mine, counts });
  }
  if (!m) return json({ ok: false, error: 'login' }, 401);
  let b = {}; try { b = await request.json(); } catch (e) {}
  const bk = books.find((x) => x.id === b.id), stars = parseInt(b.stars, 10);
  if (!bk || !(stars >= 1 && stars <= 5)) return json({ ok: false, error: 'invalid' }, 400);
  if (!bk.free) { const o = (await db(env, `ctcb_orders?email=eq.${enc(m.email)}&item_id=eq.${enc(bk.id)}&status=eq.paid&select=id`).catch(() => [])) || []; if (!o.length) return json({ ok: false, error: 'buy' }, 403); }
  try { await db(env, 'ctcb_ratings', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ member_id: m.id, email: m.email, name: m.name, kind: 'book', target: bk.id, title: (bk.t || [])[0], stars, comment: clean(b.comment, 800) }) }); }
  catch (e) { return json({ ok: false, error: /409|dup|unique/i.test(String(e.message || e)) ? 'dup' : 'off' }, 409); }
  return json({ ok: true });
}

// ===== كوبونات الخصم (الكتب المدفوعة) =====
export async function coupons(env) { try { const [r] = (await db(env, 'ctcb_content?key=eq.COUPONS&select=data')) || []; return Array.isArray(r && r.data) ? r.data : []; } catch (e) { return []; } }
export async function applyCoupon(env, code, book) {
  code = String(code || '').trim().toUpperCase(); if (!code) return { ok: true, price: +book.price || 0, discount: 0 };
  const c = (await coupons(env)).find((x) => x && String(x.code).toUpperCase() === code && x.on !== false);
  const d = today();
  if (!c || (c.from && d < c.from) || (c.to && d > c.to)) return { ok: false, error: 'coupon' };
  if (Array.isArray(c.books) && c.books.length && !c.books.includes(book.id)) return { ok: false, error: 'coupon' };
  if (+c.max > 0) { const used = (await db(env, `ctcb_orders?coupon=eq.${enc(code)}&status=in.(pending,paid)&select=id`).catch(() => [])) || []; if (used.length >= +c.max) return { ok: false, error: 'couponused' }; }
  const p = +book.price || 0, disc = Math.min(p, c.type === 'amt' ? +c.v || 0 : Math.round(p * Math.min(100, +c.v || 0)) / 100);
  return { ok: true, code, price: Math.round((p - disc) * 100) / 100, discount: Math.round(disc * 100) / 100 };
}

// ===== لوحة التحكم: الإحصاءات وسجل الأخطاء =====
export async function statsRoutes(env, admin, route, request, body) {
  const u = new URL(request.url), m = request.method;
  if (route === 'errors') {
    if (m === 'DELETE') { await db(env, `ctcb_errors?at=lt.${enc(new Date().toISOString())}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); return json({ ok: true }); }
    try { return json({ ok: true, items: (await db(env, 'ctcb_errors?select=*&order=at.desc&limit=300')) || [] }); } catch (e) { return json({ ok: false, error: 'off', detail: 'شغّل supabase/phase4.sql أولاً' }, 503); }
  }
  if (route === 'watch') { try { return json({ ok: true, items: (await db(env, 'ctcb_watch?select=target,title,deadline,notified,created_at')) || [] }); } catch (e) { return json({ ok: true, items: [] }); } }
  if (route === 'analytics') {
    const days = Math.min(365, Math.max(7, parseInt(u.searchParams.get('days'), 10) || 30));
    const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
    let S; try { S = []; for (let off = 0; off < 50000; off += 1000) { const r = (await db(env, `ctcb_stats?day=gte.${since}&select=day,key,n&limit=1000&offset=${off}`)) || []; S.push(...r); if (r.length < 1000) break; } }
    catch (e) { return json({ ok: false, error: 'off', detail: 'شغّل supabase/phase4.sql أولاً لتفعيل الإحصاءات' }, 503); }
    const [orders, entries, contests, reqs] = await Promise.all([
      db(env, 'ctcb_orders?select=amount,currency,status,created_at,paid_at,title,coupon').catch(() => []),
      db(env, 'ctcb_contest_entries?select=contest_id,submitted_at').catch(() => []),
      db(env, 'ctcb_contests?select=id,title,start_at').catch(() => []),
      db(env, `ctcb_requests?created_at=gte.${since}&select=kind,created_at`).catch(() => []),
    ]);
    return json({ ok: true, days, since, stats: S, orders: orders || [], entries: entries || [], contests: contests || [], requests: reqs || [] });
  }
  return json({ ok: false, error: 'not found' }, 404);
}
