// اعتماد تقييم أو حذفه من الرابط المرسل إلى بريد المركز
import { db, page } from '../../_lib.js';

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url), id = u.searchParams.get('id') || '', action = u.searchParams.get('action');
  if (!env.ADMIN_KEY || u.searchParams.get('key') !== env.ADMIN_KEY || !/^[0-9a-f-]{36}$/.test(id)) return page('رابط غير صالح.');
  try {
    if (action === 'approve') {
      const rows = await db(env, `ctcb_reviews?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) });
      return page(rows.length ? 'تم اعتماد التعليق ونشره على الموقع.' : 'التعليق غير موجود.');
    }
    if (action === 'delete') {
      const rows = await db(env, `ctcb_reviews?id=eq.${id}`, { method: 'DELETE' });
      return page(rows.length ? 'تم حذف التعليق.' : 'التعليق غير موجود.');
    }
  } catch (e) { return page('حدث خطأ، حاول مرة أخرى.'); }
  return page('رابط غير صالح.');
}
