// طلبات التسجيل وحجز جلسات المستشار المهني: تُحفظ في Supabase وتُرسل إلى بريد المركز عبر Resend
import { json, clean, sendMail, db } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  const f = await request.formData();
  if (f.get('website')) return json({ ok: true }); // حقل مخفي لصد الرسائل الآلية
  const name = clean(f.get('name'), 120), phone = clean(f.get('phone'), 40), email = clean(f.get('email'), 160);
  const message = clean(f.get('message'), 4000), kind = clean(f.get('subject'), 80) || 'طلب تسجيل جديد من الموقع';
  if (!name || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return json({ ok: false, error: 'invalid' }, 400);

  // رقم البرنامج المختار في نموذج التسجيل: يربط الحجز بالدورة ومدربها في حساب المتدرب
  const pv = parseInt(f.get('prog'), 10), wa = f.get('wa') === '1';
  let meta = Number.isInteger(pv) && pv >= 0 && pv < 1000 ? { p: pv } : null;
  if (wa) meta = { ...(meta || {}), wa: 1 }; // موافقة المسجّل على تذكيرات واتساب
  const row = { kind, name, phone, email, message };
  try { await db(env, 'ctcb_requests', { method: 'POST', body: JSON.stringify(meta ? { ...row, meta } : row) }); }
  catch (e) { if (meta) { try { await db(env, 'ctcb_requests', { method: 'POST', body: JSON.stringify(row) }); } catch (e2) {} } /* البريد يكفي إن تعذّر الحفظ */ }
  const sent = await sendMail(env, { subject: `${kind} - ${name}`, text: message, replyTo: email });
  return sent ? json({ ok: true }) : json({ ok: false, error: 'mail' }, 502);
}
