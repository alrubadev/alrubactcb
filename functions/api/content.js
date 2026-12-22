// محتوى الموقع المعدَّل من لوحة التحكم (عام للقراءة فقط)
// المفاتيح الخاصة (مستحقات المدربين وسجل التذكيرات) لا تُرسل للعامة أبداً
import { json, db } from '../_lib.js';

const PRIVATE = ['DUES', 'PROPS', 'FTAPPS', 'REMLOG', 'MOUS'];

export async function onRequestGet({ env }) {
  try {
    const rows = await db(env, `ctcb_content?select=key,data,updated_at&key=not.in.(${PRIVATE.join(',')})`);
    const content = {};
    for (const r of rows || []) if (!PRIVATE.includes(r.key)) content[r.key] = r.data;
    return new Response(JSON.stringify({ ok: true, content }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' },
    });
  } catch (e) { return json({ ok: true, content: {} }); }
}
