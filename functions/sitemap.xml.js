// خريطة الموقع لمحركات البحث: alrubactcb.com/sitemap.xml
import { loadData, SITE } from './_seo.js';

export async function onRequestGet({ request, env }) {
  const d = await loadData(env, request);
  const u = (loc, lastmod, pr) => `<url><loc>${SITE}${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${pr ? `<priority>${pr}</priority>` : ''}</url>`;
  const today = new Date().toISOString().slice(0, 10);
  const urls = [u('/', today, '1.0')];
  for (const p of d.POSTS) if (p && /^[a-z0-9-]+$/.test(p.s || '')) urls.push(u('/blog/' + p.s, /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : '', '0.8'));
  for (const k of Object.keys(d.PIMG)) { const m = d.PIMG[k]; if (m && d.P[k] && /^[a-z0-9-]+$/.test(m[0] || '')) urls.push(u('/program/' + m[0], '', '0.8')); }
  for (const t of d.T) if (t && /^[a-z0-9-]+$/.test(t.s || '')) urls.push(u('/trainer/' + t.s, '', '0.6'));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
