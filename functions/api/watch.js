// «نبّهني قبل الإغلاق»: تذكير العضو ببريد قبل إغلاق المنحة بأسبوع
import { json } from '../_lib.js';
import { watchRoute } from '../_p4.js';
export async function onRequest({ request, env }) {
  try { return await watchRoute(env, request); } catch (e) { return json({ ok: false, error: 'server' }, 500); }
}
