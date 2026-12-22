// المقترحات والملاحظات: من الزائر (بالاسم والبريد) أو من العضو المسجل (يتابعها من «حسابي»)
import { json, db, clean, sendMail, readToken } from '../_lib.js';
import { FB_KINDS } from '../_admin2.js';

export async function onRequestPost({ request, env }) {
  let b = {}; try { b = await request.json(); } catch (e) {}
  if (b.website) return json({ ok: true });
  let m = null;
  const sess = await readToken(env, (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (sess) { try { [m] = (await db(env, `ctcb_members?id=eq.${sess.id}&select=id,email,name,cc,phone`)) || []; } catch (e) {} if (m && m.email !== sess.e) m = null; }
  const name = m ? m.name : clean(b.name, 120), email = m ? m.email : clean(b.email, 160).toLowerCase(), phone = m ? `${m.cc || ''}${m.phone || ''}` : clean(b.phone, 30);
  const kind = FB_KINDS[b.kind] ? b.kind : 'suggestion', subject = clean(b.subject, 160), text = String(b.body || '').replace(/\u0000/g, '').replace(/<[^>]*>/g, '').trim().slice(0, 4000);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || text.length < 5) return json({ ok: false, error: 'invalid' }, 400);
  let row;
  try { [row] = await db(env, 'ctcb_feedback', { method: 'POST', body: JSON.stringify({ member_id: m ? m.id : null, email, name, phone, kind, subject, body: text }) }); }
  catch (e) { /* قبل تشغيل phase2.sql: يصل بالبريد فقط */ }
  const sent = await sendMail(env, { kind: 'feedback-in', subject: `${FB_KINDS[kind]} جديد من الموقع - ${name}`, text: `${FB_KINDS[kind]} من ${name} (${email}${phone ? ' · ' + phone : ''})${m ? ' — عضو مسجل' : ' — زائر'}\n\nالموضوع: ${subject || '-'}\n\n${text}\n\nللرد: لوحة التحكم ← المقترحات والملاحظات`, replyTo: email });
  return row || sent ? json({ ok: true, id: row ? row.id : null }) : json({ ok: false, error: 'server' }, 500);
}
