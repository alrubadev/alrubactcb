// تقييمات المتدربين: GET يعرض المعتمدة فقط، POST يستقبل تقييماً جديداً للمراجعة
import { json, clean, sendMail, db } from '../_lib.js';

export async function onRequestGet({ env }) {
  try {
    const rows = await db(env, 'ctcb_reviews?status=eq.approved&select=id,name,program,stars,text,lang,created_at&order=created_at.desc&limit=60');
    return json({ ok: true, reviews: (rows || []).map(r => ({ ...r, date: String(r.created_at).slice(0, 10) })) });
  } catch (e) { return json({ ok: true, reviews: [] }); }
}

export async function onRequestPost({ request, env }) {
  const f = await request.formData();
  if (f.get('website')) return json({ ok: true });
  const r = {
    name: clean(f.get('name'), 80), program: clean(f.get('program'), 160),
    stars: Math.max(1, Math.min(5, parseInt(f.get('stars'), 10) || 0)),
    text: clean(f.get('text'), 800), lang: ['ar', 'en', 'zh'].includes(f.get('lang')) ? f.get('lang') : 'ar',
  };
  if (!r.name || r.text.length < 10 || !f.get('stars')) return json({ ok: false, error: 'invalid' }, 400);
  let row;
  try { [row] = await db(env, 'ctcb_reviews', { method: 'POST', body: JSON.stringify(r) }); } catch (e) { return json({ ok: false, error: 'store' }, 500); }

  const base = new URL(request.url).origin + '/api/reviews/moderate';
  const k = encodeURIComponent(env.ADMIN_KEY || '');
  await sendMail(env, {
    subject: `تقييم جديد من متدرب - ${r.name}`,
    text: `تقييم جديد بانتظار المراجعة\n\nالاسم: ${r.name}\nالتقييم: ${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}\n\n${r.text}\n\nلاعتماده ونشره:\n${base}?action=approve&id=${row.id}&key=${k}\n\nلحذفه:\n${base}?action=delete&id=${row.id}&key=${k}\n`,
  });
  return json({ ok: true });
}
