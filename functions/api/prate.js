// متوسط تقييمات البرامج للعامة: من تقييمات المتدربين بعد الإتمام (ctcb_ratings kind=course target=p:i)
// ومن آراء المتدربين المعتمدة (ctcb_reviews) التي ذُكر فيها اسم البرنامج
import { db } from '../_lib.js';
import { siteData, progIndex } from '../_lms.js';

export async function onRequestGet({ request, env }) {
  const S = {};
  const add = (i, s) => { s = +s; if (!(i >= 0) || !(s >= 1 && s <= 5)) return; const x = S[i] || (S[i] = [0, 0]); x[0] += s; x[1]++; };
  try {
    const [R, V] = await Promise.all([
      db(env, 'ctcb_ratings?kind=eq.course&status=eq.visible&target=like.p:*&select=target,stars&limit=20000').catch(() => []),
      db(env, 'ctcb_reviews?status=eq.approved&select=program,stars&limit=5000').catch(() => []),
    ]);
    for (const r of R || []) add(parseInt(String(r.target).slice(2), 10), r.stars);
    if ((V || []).some((v) => v.program)) {
      let P = [];
      try { P = (await siteData(env, new URL(request.url).origin)).P || []; } catch (e) {}
      for (const v of V || []) if (v.program) add(progIndex(P, v.program), v.stars);
    }
  } catch (e) {}
  const r = {};
  for (const [i, [s, n]] of Object.entries(S)) r[i] = [Math.round((s / n) * 10) / 10, n];
  return new Response(JSON.stringify({ ok: true, r }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
