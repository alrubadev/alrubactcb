// خريطة الموقع لمحركات البحث: alrubactcb.com/sitemap.xml
import { loadData, SITE } from './_seo.js';
import { db, numberBooks } from './_lib.js';
const SLUG = { sc: { in: 'india', cn: 'china', tr: 'turkey', sa: 'saudi-arabia', isdb: 'isdb', hu: 'hungary', bn: 'brunei', em: 'erasmus-mundus' }, pv: { cn: 'china', in: 'india', tr: 'turkey' } };

export async function onRequestGet({ request, env }) {
  const d = await loadData(env, request);
  const u = (loc, lastmod, pr) => `<url><loc>${SITE}${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${pr ? `<priority>${pr}</priority>` : ''}</url>`;
  const today = new Date().toISOString().slice(0, 10);
  const urls = [u('/', today, '1.0')];
  for (const p of d.POSTS) if (p && /^[a-z0-9-]+$/.test(p.s || '')) urls.push(u('/blog/' + p.s, /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : '', '0.8'));
  for (const k of Object.keys(d.PIMG)) { const m = d.PIMG[k]; if (m && d.P[k] && /^[a-z0-9-]+$/.test(m[0] || '')) urls.push(u('/program/' + m[0], '', '0.8')); }
  for (const t of d.T) if (t && /^[a-z0-9-]+$/.test(t.s || '')) urls.push(u('/trainer/' + t.s, '', '0.6'));
  // البوابات: المنح، والدراسة على النفقة الخاصة، والمكتبة، والأعمال المنجزة، والمسابقة
  let C = {};
  try { for (const r of (await db(env, 'ctcb_content?select=key,data&key=in.(SCH,LIB,WORKS)')) || []) C[r.key] = r.data; } catch (e) {}
  if (!(C.SCH && Array.isArray(C.SCH.sc))) { try { const r = await env.ASSETS.fetch(new URL('/data/defaults.json', request.url)); if (r.ok) C.SCH = { ...((await r.json()).SCH || {}), ...(C.SCH || {}) }; } catch (e) {} }
  const ok = (s) => /^[a-z0-9-]+$/.test(s || '');
  for (const [pth, pr] of [['/programs', '0.9'], ['/trainers', '0.8'], ['/calendar', '0.8'], ['/services', '0.7'], ['/opportunities', '0.7'], ['/about', '0.6'], ['/courses', '0.7'], ['/verify', '0.5'], ['/register', '0.6'], ['/blog', '0.7'], ['/contact', '0.5']]) urls.push(u(pth, '', pr));
  for (const c of ['mining', 'processing', 'safety', 'management', 'design-labs', 'research']) urls.push(u('/programs/' + c, '', '0.7'));
  urls.push(u('/scholarships', '', '0.8'), u('/study-abroad', '', '0.8'), u('/library', '', '0.8'), u('/works', '', '0.7'), u('/contest', '', '0.5'));
  for (const [k, base] of [['sc', '/scholarships/'], ['pv', '/study-abroad/']]) for (const b of (k === 'pv' && C.SCH && C.SCH.pvClosed ? [] : (C.SCH && C.SCH[k]) || [])) { const sl = b && (b.slug || SLUG[k][b.id] || b.id); if (b && b.on !== false && ok(sl)) urls.push(u(base + sl, '', '0.7')); }
  const LB = numberBooks(C.LIB || {});
  for (const c of (Array.isArray(LB.cats) && LB.cats.length ? LB.cats : [{ id: 'engineering' }, { id: 'management' }, { id: 'computing' }, { id: 'research' }])) if (c && ok(c.id) && c.on !== false) urls.push(u('/library/' + c.id, '', '0.6'));
  for (const b of LB.books || []) if (b && b.st !== 'draft' && ok(b.slug || b.id)) urls.push(u('/library/book/' + (b.slug || b.id), /^\d{4}-\d{2}-\d{2}$/.test(b.added || '') ? b.added : '', '0.6'));
  const W = C.WORKS || {};
  for (const c of (Array.isArray(W.cats) && W.cats.length ? W.cats : ['courses', 'websites', 'partnerships', 'studies', 'research', 'awards'].map((id) => ({ id })))) if (c && ok(c.id) && c.on !== false) urls.push(u('/works/' + c.id, '', '0.5'));
  for (const x of W.items || []) if (x && x.st !== 'draft' && ok(x.slug || x.id)) urls.push(u('/works/item/' + (x.slug || x.id), '', '0.6'));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
