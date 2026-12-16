// صفحة المقال بعنوان حقيقي: alrubactcb.com/blog/<slug>
import { loadData, render, esc, pair, clip, SITE, ORG } from '../_seo.js';

export async function onRequestGet(ctx) {
  const { params, request, env } = ctx;
  const slug = String(params.slug || '');
  if (!/^[a-z0-9-]+$/.test(slug)) return env.ASSETS.fetch(request); // مثل blog/posts.json
  const d = await loadData(env, request);
  const p = d.POSTS.find((x) => x && x.s === slug);
  if (!p) return Response.redirect(new URL('/#blog', request.url).toString(), 302);
  const au = p.au && d.T.find((x) => x.s === p.au);
  const title = pair(p.t), desc = clip(pair(p.x));
  const body = `<article><h1>${esc(title)}</h1><p>${esc(pair(p.x))}</p>${au ? `<p>بقلم ${esc(pair(au.n))}</p>` : ''}` +
    (p.b || []).map((b) => b.h ? `<h2>${esc(pair(b.h))}</h2>` : b.ul ? `<ul>${b.ul.map((u) => `<li>${esc(pair(u))}</li>`).join('')}</ul>` : b.p ? `<p>${esc(pair(b.p))}</p>` : '').join('') + `</article>`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: title, description: desc,
    inLanguage: 'ar', datePublished: p.date, dateModified: p.date, mainEntityOfPage: SITE + '/blog/' + slug,
    image: p.img ? (SITE + '/' + String(p.img).replace(/^\/+/, '')) : undefined,
    author: au ? { '@type': 'Person', name: pair(au.n), url: SITE + '/trainer/' + au.s } : ORG,
    publisher: ORG,
  };
  return render(env, request, { path: '/blog/' + slug, title, desc, img: p.img, ld, body });
}
