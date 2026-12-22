// صفحة المدرب بعنوان حقيقي: alrubactcb.com/trainer/<slug>
import { loadData, render, esc, pair, clip, SITE, ORG } from '../_seo.js';

export async function onRequestGet(ctx) {
  const { params, request, env } = ctx;
  const slug = String(params.slug || '');
  if (!/^[a-z0-9-]+$/.test(slug)) return env.ASSETS.fetch(request);
  const d = await loadData(env, request);
  const r = d.T.find((x) => x && x.s === slug);
  if (!r) { const n = d.T.find((x) => x && (x.al || []).includes(slug)); if (n) return Response.redirect(new URL('/trainer/' + n.s, request.url).toString(), 301); }
  if (!r) return Response.redirect(new URL('/#trainers', request.url).toString(), 302);
  let img = r.img || '';
  if (!img) {
    try { const a = await env.ASSETS.fetch(new URL(`/assets/trainers/${r.ps || slug}.jpg`, request.url)); if (a.ok) img = `assets/trainers/${r.ps || slug}.jpg`; } catch (e) {}
  }
  const name = pair(r.n), role = pair(r.r), desc = clip(pair(r.sum) || role);
  const list = (h, a) => (a && a.length ? `<h2>${h}</h2><ul>${a.map((x) => `<li>${esc(pair(x))}</li>`).join('')}</ul>` : '');
  const body = `<article><h1>${esc(name)}</h1><p>${esc(role)}</p><p>${esc(pair(r.sum))}</p>${list('المؤهلات العلمية', r.edu)}${list('المناصب والخبرات', r.job)}${list('مجالات الخبرة', r.sp)}</article>`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Person', name, alternateName: pair(r.n, 1), jobTitle: role,
    description: desc, url: SITE + '/trainer/' + slug, image: img ? SITE + '/' + img : undefined, worksFor: ORG,
  };
  return render(env, request, { path: '/trainer/' + slug, title: name + ' — ' + role, desc, img: img || 'assets/og-home.jpg', ld, body, type: 'profile' });
}
