// صفحة البرنامج التدريبي بعنوان حقيقي: alrubactcb.com/program/<slug>
import { loadData, render, esc, pair, clip, SITE, ORG } from '../_seo.js';

const LV = { b: 'مبتدئ', i: 'متوسط', a: 'متقدم' };

export async function onRequestGet(ctx) {
  const { params, request, env } = ctx;
  const slug = String(params.slug || '');
  if (!/^[a-z0-9-]+$/.test(slug)) return env.ASSETS.fetch(request);
  const d = await loadData(env, request);
  const i = Object.keys(d.PIMG).find((k) => d.PIMG[k] && d.PIMG[k][0] === slug && d.P[k]);
  if (i == null) return Response.redirect(new URL('/#programs', request.url).toString(), 302);
  const p = d.P[i], pd = d.PD[i] || {}, m = d.PIMG[i], cat = d.C[p[0]] || [];
  const title = p[3];
  const ax = (pd.ax || []).map((x) => pair(x)), out = (pd.out || []).map((x) => pair(x));
  const desc = clip(`برنامج تدريبي ${cat[0] ? 'في ' + cat[0] : ''} مدته ${p[1]} أيام، المستوى ${LV[p[2]] || ''}. ${ax.length ? 'المحاور: ' + ax.join('، ') : ''}`);
  const img = m[2] || `assets/programs/${m[0]}-full.jpg`;
  const body = `<article><h1>${esc(title)}</h1><p>${esc(p[4] || '')}</p><p>${esc(cat[0] || '')} · ${esc(p[1])} أيام · ${esc(LV[p[2]] || '')}</p>` +
    (ax.length ? `<h2>محاور البرنامج</h2><ul>${ax.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '') +
    (out.length ? `<h2>مخرجات البرنامج</h2><ul>${out.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '') + `</article>`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Course', name: title, alternateName: p[4] || undefined,
    description: desc, courseCode: m[1] || undefined, inLanguage: 'ar', url: SITE + '/program/' + slug,
    provider: ORG, image: SITE + '/' + img,
    timeRequired: `P${p[1]}D`, educationalLevel: LV[p[2]] || undefined, teaches: out.length ? out : undefined,
  };
  return render(env, request, { path: '/program/' + slug, title, desc, img, ld, body, type: 'website' });
}
