// المكتبة الإلكترونية للزوار والأعضاء: رابط مؤقت للقراءة أو التحميل بعد التحقق، وطلب شراء بالتحويل البنكي، وطلباتي
import { json } from '../../_lib.js';
import { libraryPublic } from '../../_p3.js';
export async function onRequest({ request, env, params }) {
  try { return await libraryPublic(env, request, [].concat(params.path || []).join('/')); }
  catch (e) { return json({ ok: false, error: 'server', detail: String(e.message || e).slice(0, 160) }, 500); }
}
