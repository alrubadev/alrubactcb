// صفحات حقيقية لمحركات البحث ومنصات التواصل: /blog/x و /program/x و /trainer/x
// تُرسل الصفحة نفسها (index.html) مع عنوان ووصف وصورة معاينة وبيانات منظمة ونص المحتوى، ثم يكمل الموقع عمله عادياً
import { db } from './_lib.js';

export const SITE = 'https://alrubactcb.com';
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ORG = { '@type': 'EducationalOrganization', name: 'مركز الربى للتدريب وبناء القدرات', alternateName: 'Al-Ruba Center for Training & Capacity Building', url: SITE + '/', logo: SITE + '/assets/logo-full.png' };

// المقالات التي استُبدلت: إن بقيت القديمة في المحتوى المحفوظ نعرض الجديدة مكانها كما يفعل الموقع
const POST_SWAP = [['design-of-experiments-mineral-processing', 'gold-extraction-method-factors'], ['lockout-tagout-basics', 'crushing-size-reduction']];

async function asset(env, request, path) {
  try {
    const r = await env.ASSETS.fetch(new URL(path, request.url));
    return r.ok ? r : null;
  } catch (e) { return null; }
}

export async function loadData(env, request) {
  const [dr, pr] = await Promise.all([asset(env, request, '/data/defaults.json'), asset(env, request, '/blog/posts.json')]);
  const D = dr ? await dr.json().catch(() => ({})) : {};
  const FP = pr ? await pr.json().catch(() => []) : [];
  let C = {};
  try {
    const rows = await db(env, 'ctcb_content?select=key,data&key=in.(P,PD,PIMG,T,POSTS)');
    for (const r of rows || []) C[r.key] = r.data;
  } catch (e) { C = {}; }
  const P = Array.isArray(C.P) ? C.P : (D.P || []);
  const PD = { ...(D.PD || {}), ...(C.PD || {}) };
  const PIMG = { ...(D.PIMG || {}), ...(C.PIMG || {}) };
  const T = Array.isArray(C.T) ? C.T : (D.T || []);
  for (const x of T) { if (!x || x.img || x.ps || !x.n || (D.T || []).some((d) => d && d.s === x.s)) continue; const d = (D.T || []).find((d) => d && d.n && d.n[0] === x.n[0] && d.s !== x.s && !T.some((y) => y && y.s === d.s)); if (d) { x.ps = d.s; x.al = [...new Set([...(x.al || []), d.s])]; } }
  for (let i = T.length - 1; i >= 0; i--) if (T[i] && T[i].h) T.splice(i, 1); // مدرب مخفي من لوحة التحكم
  let POSTS = Array.isArray(C.POSTS) ? C.POSTS.slice() : (Array.isArray(FP) && FP.length ? FP : (D.POSTS || []));
  POSTS = POSTS.filter((x) => !(x && x.h)); // مقال مخفي من لوحة التحكم
  const DEFP = (Array.isArray(FP) && FP.length ? FP : (D.POSTS || []));
  for (const [o, n] of POST_SWAP) {
    const i = POSTS.findIndex((x) => x && x.s === o), np = DEFP.find((x) => x.s === n);
    if (i > -1 && np && !POSTS.some((x) => x && x.s === n)) POSTS.splice(i, 1, np);
  }
  POSTS = POSTS.map((x) => { const d = DEFP.find((y) => y.s === x.s); return d ? { ...x, img: x.img || d.img, au: x.au || d.au } : x; });
  return { P, PD, PIMG, T, POSTS, C: (D._meta && D._meta.C) || {} };
}

const absImg = (src) => !src ? SITE + '/assets/og-home.jpg' : /^https?:\/\//.test(src) ? src : SITE + '/' + String(src).replace(/^\/+/, '');

// يبني الصفحة: يستبدل كتلة <!--seo--> في index.html ويضيف المحتوى المقروء
export async function render(env, request, { path, title, desc, img, ld, body, type = 'article', status = 200 }) {
  const r = await asset(env, request, '/');
  if (!r) return Response.redirect(new URL('/', request.url).toString(), 302);
  let html = await r.text();
  const url = SITE + path, image = absImg(img);
  const head = `<!--seo-->
<title>${esc(title)} | مركز الربى للتدريب وبناء القدرات</title>
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="مركز الربى للتدريب وبناء القدرات">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:locale" content="ar_AR">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<!--/seo-->`;
  html = html.replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, head)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`)
    .replace(/<body([^>]*)>/, `<body$1><div id="seoprer" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:normal">${body}</div>`);
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store' } });
}

export const pair = (v, i = 0) => (Array.isArray(v) ? (v[i] || v[0] || '') : (v || ''));
export const clip = (s, n = 160) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
export { ORG };
