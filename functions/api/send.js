// طلبات التسجيل وحجز جلسات المستشار المهني: تُحفظ في Supabase وتُرسل إلى بريد المركز عبر Resend
import { json, clean, sendMail, db, upload } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  const f = await request.formData();
  if (f.get('website')) return json({ ok: true }); // حقل مخفي لصد الرسائل الآلية
  const name = clean(f.get('name'), 120), phone = clean(f.get('phone'), 40), email = clean(f.get('email'), 160);
  const message = clean(f.get('message'), 4000), kind = clean(f.get('subject'), 80) || 'طلب تسجيل جديد من الموقع';
  if (!name || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return json({ ok: false, error: 'invalid' }, 400);

  let msg = message;
  // إيصال الدفع (اختياري): صورة أو PDF حتى 5 ميجابايت، باسم عشوائي يصعب تخمينه
  const rc = f.get('receipt');
  if (rc && typeof rc !== 'string' && rc.size) {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[rc.type];
    if (!ext || rc.size > 5 * 1024 * 1024) return json({ ok: false, error: 'receipt' }, 400);
    try {
      const rnd = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const url = await upload(env, `receipts/${new Date().toISOString().slice(0, 7)}/${rnd}.${ext}`, await rc.arrayBuffer(), rc.type);
      msg += `\n\nإيصال الدفع / Payment receipt: ${url}`;
    } catch (e) { msg += '\n\n(أرفق المتقدم إيصالاً لكن تعذّر حفظه، اطلبه منه)'; }
  }
  try { await db(env, 'ctcb_requests', { method: 'POST', body: JSON.stringify({ kind, name, phone, email, message: msg }) }); } catch (e) { /* البريد يكفي إن تعذّر الحفظ */ }
  const sent = await sendMail(env, { subject: `${kind} - ${name}`, text: msg, replyTo: email });
  return sent ? json({ ok: true }) : json({ ok: false, error: 'mail' }, 502);
}
