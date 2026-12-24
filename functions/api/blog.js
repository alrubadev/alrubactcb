// تفاعل المقالات: عدد مرات القراءة، ومتوسط التقييم، والتعليقات (التعليق لأعضاء الموقع فقط، وكل عضو يقيّم المقال مرة واحدة)
import { json, clean, db } from '../_lib.js';
import { member } from '../_p3.js';

const okSlug = (s) => /^[a-z0-9][a-z0-9-]{1,99}$/.test(s || '');
const enc = encodeURIComponent;
// قبل تشغيل supabase/phase6.sql تُحفظ تقييمات المقالات بنوع book وهدف post:<slug>، وتُقرأ بالطريقتين
const rows = async (env, s, extra = '') => {
  const a = (await db(env, `ctcb_ratings?kind=eq.post&target=eq.${enc(s)}${extra}`).catch(() => [])) || [];
  const b = (await db(env, `ctcb_ratings?kind=eq.book&target=eq.${enc('post:' + s)}${extra}`).catch(() => [])) || [];
  return [...a, ...b];
};

export async function onRequestGet({ request, env }) {
  const s = new URL(request.url).searchParams.get('s') || '';
  if (!okSlug(s)) return json({ ok: false, error: 'invalid' }, 400);
  let views = 0;
  try { const S = (await db(env, `ctcb_stats?key=in.(${[`p:/blog/${s}`, `p:#post-${s}`].map((k) => '"' + enc(k) + '"').join(',')})&select=n&limit=5000`)) || []; for (const x of S) views += x.n || 0; } catch (e) {}
  const R = await rows(env, s, '&status=eq.visible&select=name,stars,comment,created_at&order=created_at.desc&limit=200');
  const n = R.length, avg = n ? Math.round((R.reduce((a, r) => a + r.stars, 0) / n) * 10) / 10 : 0;
  const comments = R.filter((r) => r.comment).slice(0, 100).map((r) => ({ name: String(r.name || '').split(/\s+/).slice(0, 2).join(' '), stars: r.stars, text: r.comment, date: String(r.created_at).slice(0, 10) }));
  let mine = null; const m = await member(env, request);
  if (m) { const M = await rows(env, s, `&email=eq.${enc(m.email)}&select=stars,comment`); if (M.length) mine = { stars: M[0].stars, comment: M[0].comment || '' }; }
  return json({ ok: true, views, avg, n, comments, mine, me: !!m });
}

export async function onRequestPost({ request, env }) {
  const m = await member(env, request);
  if (!m) return json({ ok: false, error: 'login' }, 401);
  let b = {}; try { b = await request.json(); } catch (e) {}
  const s = String(b.s || ''), stars = parseInt(b.stars, 10);
  if (!okSlug(s) || !(stars >= 1 && stars <= 5)) return json({ ok: false, error: 'invalid' }, 400);
  if ((await rows(env, s, `&email=eq.${enc(m.email)}&select=id`)).length) return json({ ok: false, error: 'dup' }, 409);
  const row = { member_id: m.id, email: m.email, name: clean(m.name, 80), kind: 'post', target: s, title: clean(b.title, 200), stars, comment: clean(b.comment, 800) };
  const put = (r) => db(env, 'ctcb_ratings', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(r) });
  try { await put(row); }
  catch (e) {
    const msg = String(e.message || e);
    if (/409|dup|unique/i.test(msg)) return json({ ok: false, error: 'dup' }, 409);
    try { await put({ ...row, kind: 'book', target: 'post:' + s }); } catch (e2) { return json({ ok: false, error: /409|dup|unique/i.test(String(e2.message || e2)) ? 'dup' : 'off' }, 409); }
  }
  return json({ ok: true });
}
