// طلبات التسجيل وحجز جلسات المستشار المهني: تُحفظ في Supabase وتُرسل إلى بريد المركز عبر Resend
import { json, clean, sendMail, db } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  const f = await request.formData();
  if (f.get('website')) return json({ ok: true }); // حقل مخفي لصد الرسائل الآلية
  const name = clean(f.get('name'), 120), phone = clean(f.get('phone'), 40), email = clean(f.get('email'), 160);
  const message = clean(f.get('message'), 4000), kind = clean(f.get('subject'), 80) || 'طلب تسجيل جديد من الموقع';
  if (!name || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return json({ ok: false, error: 'invalid' }, 400);

  try { await db(env, 'ctcb_requests', { method: 'POST', body: JSON.stringify({ kind, name, phone, email, message }) }); } catch (e) { /* البريد يكفي إن تعذّر الحفظ */ }
  const sent = await sendMail(env, { subject: `${kind} - ${name}`, text: message, replyTo: email });
  return sent ? json({ ok: true }) : json({ ok: false, error: 'mail' }, 502);
}
