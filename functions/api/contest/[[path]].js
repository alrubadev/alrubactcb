// المسابقة الشهرية: المسابقة الجارية والأرشيف، بدء المشاركة، وتسليم الإجابات (التصحيح على الخادم)
import { json } from '../../_lib.js';
import { contestPublic } from '../../_p3.js';
import { hourly } from '../../_p4.js';
export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  if (request.method === 'GET') ctx.waitUntil(hourly(env).catch(() => {}));
  try { return await contestPublic(env, request, [].concat(params.path || []).join('/')); }
  catch (e) { return json({ ok: false, error: 'server', detail: String(e.message || e).slice(0, 160) }, 500); }
}
