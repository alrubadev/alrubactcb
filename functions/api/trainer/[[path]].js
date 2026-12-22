// بوابة المدرب: الدخول برمز البريد، وبيانات المدرب، وإرسال التعديلات للاعتماد، والرسائل مع الإدارة
import { json } from '../../_lib.js';
import { trainerApi } from '../../_trainer.js';
export async function onRequest(ctx) {
  try { return await trainerApi(ctx, [].concat(ctx.params.path || []).join('/')); }
  catch (e) { return json({ ok: false, error: 'server', detail: String(e.message || e).slice(0, 160) }, 500); }
}
