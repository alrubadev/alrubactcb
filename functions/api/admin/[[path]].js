// واجهة لوحة التحكم: كل الطلبات تتطلب دخول المدير
import { json, db, upload, authAdmin, clean } from '../../_lib.js';

const KEYS = ['P', 'PD', 'PIMG', 'T', 'E', 'NEWS', 'SV', 'DONE', 'POSTS', 'SET', 'QUOTES'];
const uuid = (v) => /^[0-9a-f-]{36}$/.test(String(v || ''));

export async function onRequest({ request, env, params }) {
  const admin = await authAdmin(env, request);
  if (!admin) return json({ ok: false, error: 'auth' }, 401);
  const route = [].concat(params.path || []).join('/');
  const m = request.method, u = new URL(request.url), q = (k) => u.searchParams.get(k);
  const body = async () => { try { return await request.json(); } catch (e) { return {}; } };

  try {
    if (route === 'me') return json({ ok: true, email: admin.email });

    if (route === 'stats' && m === 'GET') {
      const [rq, rv, ce] = await Promise.all([
        db(env, 'ctcb_requests?select=id,status'), db(env, 'ctcb_reviews?select=id,status'), db(env, 'ctcb_certs?select=code'),
      ]);
      return json({ ok: true, requests: rq.length, newRequests: rq.filter((r) => r.status !== 'done').length,
        reviews: rv.length, pendingReviews: rv.filter((r) => r.status === 'pending').length, certs: ce.length });
    }

    if (route === 'content') {
      if (m === 'GET') {
        const rows = await db(env, 'ctcb_content?select=key,data,updated_at');
        return json({ ok: true, content: Object.fromEntries(rows.map((r) => [r.key, r.data])), updated: Object.fromEntries(rows.map((r) => [r.key, r.updated_at])) });
      }
      if (m === 'PUT') {
        const b = await body(); const items = Array.isArray(b.items) ? b.items : [b];
        const rows = items.filter((x) => KEYS.includes(x.key) && x.data !== undefined).map((x) => ({ key: x.key, data: x.data, updated_at: new Date().toISOString() }));
        if (!rows.length) return json({ ok: false, error: 'invalid' }, 400);
        await db(env, 'ctcb_content', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        return json({ ok: true });
      }
      if (m === 'DELETE' && KEYS.includes(q('key'))) { await db(env, `ctcb_content?key=eq.${q('key')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    if (route === 'requests' || route === 'reviews') {
      const tb = route === 'requests' ? 'ctcb_requests' : 'ctcb_reviews';
      if (m === 'GET') return json({ ok: true, items: await db(env, `${tb}?select=*&order=created_at.desc&limit=1000`) });
      const b = m === 'PATCH' ? await body() : {};
      const id = m === 'DELETE' ? q('id') : b.id;
      if (!uuid(id)) return json({ ok: false, error: 'id' }, 400);
      if (m === 'DELETE') { await db(env, `${tb}?id=eq.${id}`, { method: 'DELETE' }); return json({ ok: true }); }
      if (m === 'PATCH') {
        const ok = route === 'requests' ? ['new', 'done'] : ['pending', 'approved'];
        if (!ok.includes(b.status)) return json({ ok: false, error: 'status' }, 400);
        await db(env, `${tb}?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: b.status }) });
        return json({ ok: true });
      }
    }

    if (route === 'certs') {
      if (m === 'GET') return json({ ok: true, items: await db(env, 'ctcb_certs?select=*&order=created_at.desc&limit=5000') });
      if (m === 'PUT') {
        const b = await body();
        const r = { code: clean(b.code, 40).toUpperCase(), name: clean(b.name, 160), program: clean(b.program, 200), duration: clean(b.duration, 80), issued: /^\d{4}-\d{2}-\d{2}$/.test(b.issued || '') ? b.issued : null, note: clean(b.note, 400), file: /^https:\/\/[^\s"'<>]+$/.test(b.file || '') ? String(b.file).slice(0, 500) : null };
        if (!/^[A-Z0-9-]{3,40}$/.test(r.code) || !r.name) return json({ ok: false, error: 'invalid' }, 400);
        if (b.old && b.old !== r.code) await db(env, `ctcb_certs?code=eq.${encodeURIComponent(b.old)}`, { method: 'DELETE' });
        await db(env, 'ctcb_certs', { method: 'POST', body: JSON.stringify(r), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        return json({ ok: true });
      }
      if (m === 'DELETE') { await db(env, `ctcb_certs?code=eq.${encodeURIComponent(q('code') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    if (route === 'courses') {
      if (m === 'GET') return json({ ok: true, items: await db(env, 'ctcb_courses?select=*&order=sort.asc,created_at.desc') });
      if (m === 'PUT') {
        const b = await body();
        const id = String(b.id || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
        if (!id || !b.info || !Array.isArray(b.lessons)) return json({ ok: false, error: 'invalid' }, 400);
        const lessons = b.lessons.slice(0, 300).map((l) => ({ t: [clean(l.t?.[0], 200), clean(l.t?.[1], 200)], url: /^https:\/\/[^\s"'<>]+$/.test(l.url || '') ? String(l.url).slice(0, 600) : '', kind: ['video', 'file', 'link'].includes(l.kind) ? l.kind : 'video', dur: clean(l.dur, 20) }));
        const row = { id, info: b.info, lessons, published: !!b.published, sort: parseInt(b.sort, 10) || 0, updated_at: new Date().toISOString() };
        if (b.old && b.old !== id) {
          await db(env, 'ctcb_courses', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
          await db(env, `ctcb_course_codes?course_id=eq.${encodeURIComponent(b.old)}`, { method: 'PATCH', body: JSON.stringify({ course_id: id }), headers: { Prefer: 'return=minimal' } });
          await db(env, `ctcb_courses?id=eq.${encodeURIComponent(b.old)}`, { method: 'DELETE' });
        } else await db(env, 'ctcb_courses', { method: 'POST', body: JSON.stringify(row), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        return json({ ok: true, id });
      }
      if (m === 'DELETE') { await db(env, `ctcb_courses?id=eq.${encodeURIComponent(q('id') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    if (route === 'codes') {
      if (m === 'GET') return json({ ok: true, items: await db(env, `ctcb_course_codes?course_id=eq.${encodeURIComponent(q('course') || '')}&select=*&order=created_at.desc`) });
      if (m === 'POST') {
        const b = await body(); const course = String(b.course || '');
        const names = Array.isArray(b.names) && b.names.length ? b.names.slice(0, 500) : Array(Math.min(500, Math.max(1, parseInt(b.n, 10) || 1))).fill('');
        const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const gen = () => { const r = crypto.getRandomValues(new Uint8Array(8)); return Array.from(r, (x) => A[x % A.length]).join('').replace(/(.{4})/, '$1-'); };
        const rows = names.map((nm) => ({ code: gen(), course_id: course, name: clean(nm, 120) || null }));
        await db(env, 'ctcb_course_codes', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'return=minimal' } });
        return json({ ok: true, items: rows });
      }
      if (m === 'DELETE') { await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(q('code') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    if (route === 'upload' && m === 'POST') {
      const f = (await request.formData()).get('file');
      if (!f || typeof f === 'string') return json({ ok: false, error: 'file' }, 400);
      if (!/^(image\/(jpeg|png|webp|gif)|application\/pdf|video\/mp4)$/.test(f.type)) return json({ ok: false, error: 'type' }, 400);
      if (f.size > (f.type === 'video/mp4' ? 50 : 10) * 1024 * 1024) return json({ ok: false, error: 'size' }, 400);
      const folder = /^[a-z]+$/.test(q('folder') || '') ? q('folder') : 'misc';
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf', 'video/mp4': 'mp4' }[f.type];
      const name = `${folder}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      return json({ ok: true, url: await upload(env, name, await f.arrayBuffer(), f.type) });
    }
  } catch (e) { return json({ ok: false, error: 'server', detail: String(e.message || e).slice(0, 200) }, 500); }
  return json({ ok: false, error: 'not found' }, 404);
}
