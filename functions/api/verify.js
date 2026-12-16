// التحقق من شهادة برقمها
import { json, db, certMeta } from '../_lib.js';

export async function onRequestGet({ request, env }) {
  const code = String(new URL(request.url).searchParams.get('code') || '').trim().toUpperCase().replace(/[\/\\\s_]+/g, '-').replace(/-+/g, '-').slice(0, 40);
  if (!/^[A-Z0-9-]{3,40}$/.test(code)) return json({ ok: true, cert: null });
  try {
    const rows = await db(env, `ctcb_certs?code=eq.${encodeURIComponent(code)}&select=code,name,program,duration,issued,file,note`);
    const c = (rows && rows[0]) || null;
    if (c) { const { meta } = certMeta(c.note); delete c.note; if (meta) c.meta = meta; }
    return json({ ok: true, cert: c });
  } catch (e) { return json({ ok: false, error: 'db' }, 500); }
}
