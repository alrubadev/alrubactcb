// رابط الشهادة المختصر: alrubactcb.com/c/RCB-26-0147 ← صفحة التحقق مع النتيجة
export function onRequestGet({ params, request }) {
  const code = [].concat(params.code || '').join('-').toUpperCase().replace(/[\/\\\s_]+/g, '-').replace(/[^A-Z0-9-]/g, '').slice(0, 40);
  return Response.redirect(new URL(`/#cert-${encodeURIComponent(code)}`, request.url).toString(), 302);
}
