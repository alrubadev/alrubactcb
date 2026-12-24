// محتوى الموقع المعدَّل من لوحة التحكم (عام للقراءة فقط)
// المفاتيح الخاصة (مستحقات المدربين وسجل التذكيرات) لا تُرسل للعامة أبداً
import { json, db, numberBooks } from '../_lib.js';

const PRIVATE = ['DUES', 'PROPS', 'FTAPPS', 'REMLOG', 'MOUS', 'COUPONS', 'LIVE', 'WAREM'];

// المسودات لا تظهر للعامة، ومسارات ملفات الكتب في المخزن الخاص لا تُرسل (يُرسل فقط هل للكتاب ملف)
function pub(key, d) {
  if (!d || typeof d !== 'object') return d;
  // ما أُخفي بزر العين في لوحة التحكم لا يُرسل للزوار
  if (key === 'NEWS' && Array.isArray(d)) return d.filter((x) => !(Array.isArray(x) && x[3]));
  if (['DONE', 'QUOTES', 'POSTS', 'SV', 'T'].includes(key) && Array.isArray(d)) return d.filter((x) => !(x && !Array.isArray(x) && x.h));
  if (key === 'SCH' && d && typeof d === 'object') { const o = Array.isArray(d.items) ? { ...d, items: d.items.filter((x) => x && !x.h) } : { ...d }; if (o.pvClosed) o.pv = []; return o; }
  if (key === 'WORKS' && Array.isArray(d.items)) return { ...d, items: d.items.filter((x) => x && x.st !== 'draft') };
  if (key === 'LIB' && Array.isArray(d.books)) numberBooks(d);
  if (key === 'LIB' && Array.isArray(d.books)) return { ...d, books: d.books.filter((b) => b && b.st !== 'draft').map(({ file, file2, ...b }) => ({ ...b, hasFile: !!file, hasFile2: !!(file && file2) })) };
  return d;
}

export async function onRequestGet({ env }) {
  try {
    const rows = await db(env, `ctcb_content?select=key,data,updated_at&key=not.in.(${PRIVATE.join(',')})`);
    const content = {};
    for (const r of rows || []) if (!PRIVATE.includes(r.key)) content[r.key] = pub(r.key, r.data);
    return new Response(JSON.stringify({ ok: true, content }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' },
    });
  } catch (e) { return json({ ok: true, content: {} }); }
}
