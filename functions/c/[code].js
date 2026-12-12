// رابط الشهادة المختصر: alrubactcb.com/c/RCB-26-0147 ← صفحة التحقق مع النتيجة
export function onRequestGet({ params, request }) {
  const code = String(params.code || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
  return Response.redirect(new URL(`/?cert=${encodeURIComponent(code)}#verify`, request.url).toString(), 302);
}
