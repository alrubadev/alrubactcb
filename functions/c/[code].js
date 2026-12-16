// رابط الشهادة المختصر: alrubactcb.com/c/RCB-26-0147
// يعرض لمنصات التواصل عنواناً وصورة معاينة للشهادة، ثم ينقل الزائر إلى صفحة التحقق مع النتيجة
import { db } from '../_lib.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function onRequestGet({ params, request, env }) {
  const code = [].concat(params.code || '').join('-').toUpperCase().replace(/[\/\\\s_]+/g, '-').replace(/-+/g, '-').replace(/[^A-Z0-9-]/g, '').slice(0, 40);
  const origin = new URL(request.url).origin;
  const target = `${origin}/#cert-${encodeURIComponent(code)}`;
  let cert = null;
  if (/^[A-Z0-9-]{3,40}$/.test(code)) {
    try {
      const rows = await db(env, `ctcb_certs?code=eq.${encodeURIComponent(code)}&select=code,name,program`);
      cert = (rows && rows[0]) || null;
    } catch (e) { cert = null; }
  }
  const tr = /^ARC-TR-/.test(code);
  const title = cert && tr
    ? `شهادة تقديم برنامج تدريبي${cert.program ? ' «' + cert.program + '»' : ''} للمدرب ${cert.name} | مركز الربى للتدريب وبناء القدرات`
    : cert
    ? `شهادة ${cert.program ? '«' + cert.program + '» ' : ''}لـ ${cert.name} | مركز الربى للتدريب وبناء القدرات`
    : 'التحقق من شهادة | مركز الربى للتدريب وبناء القدرات';
  const desc = cert
    ? `شهادة معتمدة رقم ${cert.code} صادرة من مركز الربى للتدريب وبناء القدرات. اضغط للتحقق منها.`
    : 'تحقق من شهادات مركز الربى للتدريب وبناء القدرات برقم الشهادة.';
  const img = `${origin}/assets/og-cert.jpg`;
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="مركز الربى للتدريب وبناء القدرات">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(origin + '/c/' + code)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
<link rel="canonical" href="${esc(target)}">
</head><body><script>location.replace(${JSON.stringify(target)})</script>
<p><a href="${esc(target)}">فتح صفحة الشهادة</a></p></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}
