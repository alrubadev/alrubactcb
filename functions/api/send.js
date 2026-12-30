// طلبات التسجيل وحجز جلسات المستشار المهني: تُحفظ في Supabase وتُرسل إلى بريد المركز عبر Resend
import { json, clean, sendMail, db, uploadPrivate } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  const f = await request.formData();
  if (f.get('website')) return json({ ok: true }); // حقل مخفي لصد الرسائل الآلية
  const name = clean(f.get('name'), 120), phone = clean(f.get('phone'), 40), email = clean(f.get('email'), 160);
  const message = clean(f.get('message'), 4000), kind = clean(f.get('subject'), 80) || 'طلب تسجيل جديد من الموقع';
  if (!name || !phone || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return json({ ok: false, error: 'invalid' }, 400);

  // رقم البرنامج المختار في نموذج التسجيل: يربط الحجز بالدورة ومدربها في حساب المتدرب
  const pv = parseInt(f.get('prog'), 10), wa = f.get('wa') === '1';
  let meta = Number.isInteger(pv) && pv >= 0 && pv < 1000 ? { p: pv } : null;
  if (wa) meta = { ...(meta || {}), wa: 1 };
  // التسجيل في كورس مسجل من نموذج التسجيل: يُحفظ معرّف الكورس مع الطلب
  const crs = String(f.get('course') || '');
  if (/^[a-z0-9-]{2,80}$/.test(crs)) meta = { ...(meta || {}), c: crs }; // موافقة المسجّل على تذكيرات واتساب
  // حجز جلسات المستشار المهني متوقف حتى تفعيله من لوحة التحكم (التسجيل كمستشار يبقى مفتوحاً)
  if (kind === 'طلب جلسة مستشار مهني') {
    let on = false; try { const [c] = (await db(env, 'ctcb_content?select=data&key=eq.OFF')) || []; on = !!(c && c.data && c.data.adv && c.data.adv.on); } catch (e) {}
    if (!on) return json({ ok: false, error: 'soon' }, 403);
  }
  // مرفقات التدريب الميداني (الشهادة وإثبات الهوية): تُحفظ في المخزن الخاص ولا تُفتح إلا للإدارة برابط مؤقت
  const files = [];
  if (/تدريب ميداني/.test(kind)) {
    let docs = {};
    try { const [c] = (await db(env, 'ctcb_content?select=data&key=eq.FT')) || []; docs = (c && c.data && c.data.docs) || {}; } catch (e) {}
    const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
    const ym = new Date().toISOString().slice(0, 7);
    for (const [k, label] of [['cert', 'الشهادة / إفادة التخرج'], ['idf', 'إثبات الهوية']]) {
      const mode = docs[k === 'idf' ? 'id' : k] === 'opt' ? 'opt' : 'req', file = f.get(k);
      const has = file && typeof file !== 'string' && file.size > 0;
      if (!has) { if (mode === 'req') return json({ ok: false, error: 'doc', doc: k }, 400); continue; }
      const ext = TYPES[file.type];
      if (!ext || file.size > 3 * 1024 * 1024) return json({ ok: false, error: 'file', doc: k }, 400);
      const rnd = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      try { const path = await uploadPrivate(env, `ft/${ym}/${rnd}.${ext}`, await file.arrayBuffer(), file.type); files.push({ path, name: label, kind: k, at: new Date().toISOString(), size: file.size, priv: 1 }); }
      catch (e) { return json({ ok: false, error: 'store' }, 500); }
    }
  }
  const row = { kind, name, phone, email, message, ...(files.length ? { files } : {}) };
  try { await db(env, 'ctcb_requests', { method: 'POST', body: JSON.stringify(meta ? { ...row, meta } : row) }); }
  catch (e) { if (meta) { try { await db(env, 'ctcb_requests', { method: 'POST', body: JSON.stringify(row) }); } catch (e2) {} } /* البريد يكفي إن تعذّر الحفظ */ }
  const sent = await sendMail(env, { subject: `${kind} - ${name}`, text: message + (files.length ? `\n\nالمرفقات: ${files.map((x) => x.name).join('، ')} (تُفتح من لوحة التحكم ← الطلبات والحجوزات)` : ''), replyTo: email });
  return sent ? json({ ok: true }) : json({ ok: false, error: 'mail' }, 502);
}
