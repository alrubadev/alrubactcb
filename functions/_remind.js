// التذكيرات التلقائية: قبل بدء الدورة بثلاثة أيام وبيوم واحد، وطلب تقييم بعد انتهائها
// المصدر: طلبات التسجيل المحفوظة (ctcb_requests) ومواعيد الدورات القادمة (E)
import { db, sendBatch } from './_lib.js';
import { weekly } from './_backup.js';
import { hourly } from './_p4.js';

const DAY = 864e5;
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MODES = { h: 'حضوري، جدة', o: 'عن بُعد', s: 'في موقع جهتكم' };
const MO = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const norm = (s) => String(s || '').replace(/[ً-ٟـ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

async function load(env, request) {
  let D = {};
  try { const r = await env.ASSETS.fetch(new URL('/data/defaults.json', request.url)); if (r.ok) D = await r.json(); } catch (e) {}
  const C = {};
  for (const r of (await db(env, 'ctcb_content?select=key,data&key=in.(P,E,PIMG,REMLOG,SET)')) || []) C[r.key] = r.data;
  return {
    P: Array.isArray(C.P) ? C.P : D.P || [], E: Array.isArray(C.E) ? C.E : D.E || [], PIMG: { ...(D.PIMG || {}), ...(C.PIMG || {}) },
    LOG: (C.REMLOG && typeof C.REMLOG === 'object') ? C.REMLOG : {}, SET: C.SET || {},
  };
}

// يبني قائمة الرسائل المستحقة اليوم دون إرسالها
export async function plan(env, request) {
  const d = await load(env, request);
  if (d.SET.remOff) return { d, jobs: [], off: true };
  const now = new Date(), today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const since = new Date(today - 200 * DAY).toISOString();
  const reqs = (await db(env, `ctcb_requests?select=name,email,message,kind,created_at&created_at=gte.${since}&order=created_at.asc&limit=5000`)) || [];
  const regs = reqs.filter((r) => /تسجيل|registration/i.test(r.kind || '') && /@/.test(r.email || ''));
  const jobs = [];
  d.E.forEach((e) => {
    if (!e || e[5] || !d.P[e[0]]) return;
    const p = d.P[e[0]], start = Date.UTC(e[1], e[2] - 1, e[3]), len = Math.max(1, +p[1] || 1), end = start + (len - 1) * DAY;
    const until = Math.round((start - today) / DAY), after = Math.round((today - end) / DAY);
    let type = null;
    if (until === 3 || until === 1) type = 'b' + until;
    else if (after >= 1 && after <= 7) type = 'a';
    if (!type) return;
    const key = `${type}:${e[0]}:${e[1]}-${e[2]}-${e[3]}`, done = new Set(d.LOG[key] || []);
    const names = [norm(p[3]), norm(p[4])];
    const seen = new Set();
    for (const r of regs) {
      const em = String(r.email).trim().toLowerCase();
      if (seen.has(em) || done.has(em)) continue;
      if (new Date(r.created_at).getTime() > start + DAY) continue; // سجّل بعد بدء الدورة
      const m = norm(r.message);
      if (!names.some((n) => n && m.includes(n))) continue;
      seen.add(em);
      jobs.push({ key, type, email: em, name: r.name || '', prog: p[3], progEn: p[4], date: `${e[3]} ${MO[e[2] - 1]} ${e[1]}`, mode: MODES[e[4]] || MODES.h, days: len, slug: (d.PIMG[e[0]] || [])[0] || '' });
    }
  });
  return { d, jobs };
}

function mail(origin, j) {
  const url = j.slug ? `${origin}/program/${j.slug}` : `${origin}/#programs`;
  let subject, lines, btn, href;
  if (j.type === 'a') {
    subject = `شكراً لمشاركتك في «${j.prog}» — شاركنا رأيك`;
    lines = [`نشكرك على حضور برنامج «${j.prog}» في مركز الربى للتدريب وبناء القدرات.`, 'يسعدنا أن تشاركنا تقييمك للبرنامج، فرأيك يساعدنا على التطوير ويساعد غيرك على الاختيار.', 'ستصلك شهادتك من فريق المركز عند إصدارها، ويمكنك التحقق منها ومشاركتها من الموقع.'];
    btn = 'أضف تقييمك'; href = `${origin}/#reviews`;
  } else {
    const n = j.type === 'b1' ? 'غداً' : 'بعد ثلاثة أيام';
    subject = `تذكير: يبدأ برنامج «${j.prog}» ${n}`;
    lines = [`نذكّرك بأن برنامج «${j.prog}» الذي سجّلت فيه يبدأ ${n}، يوم ${j.date}.`, `طريقة التنفيذ: ${j.mode} · المدة: ${j.days} أيام.`, 'لأي استفسار راسلنا على info@alrubactcb.com أو عبر واتساب من الموقع.'];
    btn = 'تفاصيل البرنامج'; href = url;
  }
  const text = `مرحباً ${j.name}،\n\n${lines.join('\n')}\n\n${href}`;
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:620px;margin:auto;color:#1d2b26;line-height:1.9"><div style="background:#16362d;color:#f5ad48;padding:14px 20px;border-radius:12px 12px 0 0;font-weight:bold">مركز الربى للتدريب وبناء القدرات</div><div style="border:1px solid #e3e7e5;border-top:0;padding:20px;border-radius:0 0 12px 12px"><p>مرحباً ${esc(j.name)}،</p>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<p style="margin:22px 0"><a href="${esc(href)}" style="background:#f5ad48;color:#16362d;padding:10px 22px;border-radius:8px;text-decoration:none;font-weight:bold">${btn}</a></p><p style="color:#6b7a75;font-size:13px">مركز الربى للتدريب وبناء القدرات · alrubactcb.com</p></div></div>`;
  return { to: j.email, subject, text, html };
}

// يرسل الرسائل المستحقة ويسجّلها حتى لا تتكرر
export async function run(env, request) {
  // النسخة الاحتياطية الأسبوعية تعمل مع التذكيرات اليومية
  try { await weekly(env); } catch (e) {}
  try { await hourly(env); } catch (e) {}
  const { d, jobs, off } = await plan(env, request);
  if (off || !jobs.length) return { sent: 0, total: 0, off: !!off };
  const origin = new URL(request.url).origin;
  const sent = await sendBatch(env, jobs.map((j) => mail(origin, j)));
  if (sent) {
    for (const j of jobs.slice(0, sent)) (d.LOG[j.key] = d.LOG[j.key] || []).push(j.email);
    // تنظيف السجل من المواعيد التي مضى عليها أكثر من 60 يوماً
    const lim = Date.now() - 60 * DAY;
    for (const k of Object.keys(d.LOG)) { const m = k.match(/:(\d+)-(\d+)-(\d+)$/); if (m && Date.UTC(+m[1], +m[2] - 1, +m[3]) < lim) delete d.LOG[k]; }
    await db(env, 'ctcb_content', { method: 'POST', body: JSON.stringify([{ key: 'REMLOG', data: d.LOG, updated_at: new Date().toISOString() }]), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
  }
  return { sent, total: jobs.length };
}
