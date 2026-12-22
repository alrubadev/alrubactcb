// «نسيت كلمة المرور» للوحة التحكم: يُرسل رابط تعيين كلمة المرور لأعضاء فريق الإدارة فقط (والرد واحد دائماً حتى لا يُكشف من له حساب)
import { json, db } from '../_lib.js';
import { passwordLink, sendPasswordMail } from '../_admin2.js';

export async function onRequestPost({ request, env }) {
  let b = {}; try { b = await request.json(); } catch (e) {}
  const email = String(b.email || '').trim().toLowerCase();
  await new Promise((r) => setTimeout(r, 400));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ ok: true });
  const owners = String(env.ADMIN_EMAILS || '').toLowerCase().split(/[,\s]+/).filter(Boolean);
  let staff = null; try { [staff] = (await db(env, `ctcb_staff?email=eq.${encodeURIComponent(email)}&active=eq.true&select=email,name`)) || []; } catch (e) {}
  // حدّ للإرسال: رسالة واحدة لكل بريد كل دقيقتين
  let recent = []; try { recent = (await db(env, `ctcb_maillog?to_addr=eq.${encodeURIComponent(email)}&kind=eq.staff&at=gt.${new Date(Date.now() - 120e3).toISOString()}&select=id`)) || []; } catch (e) {}
  if ((owners.includes(email) || staff) && !recent.length) {
    const link = await passwordLink(env, email, new URL(request.url).origin);
    if (link) await sendPasswordMail(env, email, staff && staff.name, link, false);
  }
  return json({ ok: true });
}
