// واجهة لوحة التحكم: كل طلب يتطلب دخول عضو من فريق الإدارة، ثم يُتحقق من صلاحيته للعملية على الخادم
import { json, db, upload, authAdmin, clean, sendMail, sendBatch, hmac, certMeta, cleanMeta, PERMS, ROLES, permsOf, audit } from '../../_lib.js';
import { plan as remPlan, run as remRun } from '../../_remind.js';
import { cleanQs, cleanExam, lessonId, loadCourse, state, issueCert } from '../../_lms.js';
import { ordersAdmin, contestsAdmin } from '../../_p3.js';
import { uploadPrivate, signedUrl, removePrivate } from '../../_lib.js';
import { list as bkList, make as bkMake, weekly as bkWeekly, fetchOne as bkOne } from '../../_backup.js';
import { statsRoutes, hourly } from '../../_p4.js';
import { trainerAdmin } from '../../_trainer.js';
import { eduAdmin } from '../../_edu.js';
import { reqReply, staffRoutes, mailRoutes, translate, notifs, feedbackRoutes, REQ_STATUS } from '../../_admin2.js';

const KEYS = ['P', 'PD', 'PIMG', 'T', 'E', 'NEWS', 'SV', 'DONE', 'POSTS', 'SET', 'QUOTES', 'FEAT', 'SCH', 'FT', 'PARTNERS', 'STORIES', 'FAQ', 'CERTTPL', 'DUES', 'PROPS', 'FTAPPS', 'MOUS', 'ZHT', 'LIB', 'WORKS', 'COUPONS', 'LIVE', 'PBG', 'TICK', 'WAREM', 'OFF', 'WHY', 'WHYH'];
// صلاحية تعديل كل مفتاح من محتوى الموقع
const KEYPERM = { SET: ['settings'], CERTTPL: ['certs', 'finance'], DUES: ['finance'], PROPS: ['finance'], FTAPPS: ['requests'], MOUS: ['mous'], LIB: ['library'], COUPONS: ['library'], WAREM: ['requests'] };
const keyPerm = (k) => KEYPERM[k] || ['content'];
// المفاتيح الخاصة لا تُقرأ إلا بصلاحيتها
const PRIVATE = { DUES: ['finance'], PROPS: ['finance'], FTAPPS: ['requests'], MOUS: ['mous'], COUPONS: ['library'], LIVE: ['content'], WAREM: ['requests'] };
// صلاحية كل مسار (null = أي عضو في فريق الإدارة)
const ROUTE = { me: null, stats: null, notifs: null, content: null, requests: ['requests'], 'requests/reply': ['requests'], reviews: ['reviews'], ratings: ['reviews'], cvs: ['members'], reqfile: ['requests'], certs: ['certs'], courses: ['courses'], codes: ['courses'], codesend: ['courses'], creg: ['courses'], gcode: ['courses'], certauto: ['courses'], creg: ['courses'], enrollments: ['courses'], members: ['members'], newsletter: ['members'], reminders: ['requests'], upload: ['content', 'courses', 'certs', 'finance', 'mous', 'requests', 'settings', 'library', 'contests'], 'lib/upload': ['library'], backups: ['settings'], 'trainers/accounts': ['content'], 'live/zoom': ['content'], 'live/notify': ['content'], 'trainers/doc': null, 'trainers/rename': ['content'], 'trainers/edits': ['content'], 'trainers/msgs': ['content'], 'backups/file': ['settings'], analytics: ['reports', 'settings'], errors: ['settings'], watch: ['content'], 'lib/orders': ['library'], contests: ['contests'], 'contest-entries': ['contests'], staff: ['staff'], audit: ['staff'], feedback: ['feedback'], 'mail/log': ['settings'], 'mail/dns': ['settings'], 'mail/test': ['settings'], translate: ['content', 'courses', 'certs', 'finance', 'mous', 'feedback', 'requests'] };
const uuid = (v) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const can = (admin, list) => !list || list.some((p) => admin.perms.has(p));

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const admin = await authAdmin(env, request);
  if (!admin) return json({ ok: false, error: 'auth' }, 401);
  const route = [].concat(params.path || []).join('/');
  const isEdu = route.startsWith('edu/');
  if (!(route in ROUTE) && !isEdu) return json({ ok: false, error: 'not found' }, 404);
  if (!can(admin, isEdu ? ['edu'] : ROUTE[route])) return json({ ok: false, error: 'forbidden', detail: 'لا تملك صلاحية هذه العملية' }, 403);
  const m = request.method;
  // حذف الطلبات صلاحية مستقلة
  if (route === 'requests' && m === 'DELETE' && !admin.perms.has('requests_delete')) return json({ ok: false, error: 'forbidden', detail: 'حذف الطلبات يتطلب صلاحية «حذف الطلبات»' }, 403);
  let B = null; const body = async () => { if (B) return B; try { B = await request.json(); } catch (e) { B = {}; } return B; };
  const res = await handle(ctx, admin, route, body);
  // سجل التدقيق لكل عملية تعديل ناجحة
  if (m !== 'GET' && res.status < 400 && !['translate', 'notifs'].includes(route)) {
    const b = B || {}, u = new URL(request.url);
    const target = b.id || b.code || b.email || b.key || (Array.isArray(b.items) ? b.items.map((x) => x.key).join(',') : '') || u.searchParams.get('id') || u.searchParams.get('code') || u.searchParams.get('key') || u.searchParams.get('email') || '';
    const det = {}; for (const k of ['status', 'action', 'role', 'active', 'course', 'old', 'reset', 'cert', 'subject', 'test', 'name']) if (b[k] !== undefined && typeof b[k] !== 'object') det[k] = String(b[k]).slice(0, 120);
    if (route === 'content' && Array.isArray(b.items)) det.keys = b.items.map((x) => x.key).join(',');
    await audit(env, admin, `${m} ${route}`, target, Object.keys(det).length ? det : null, request);
  }
  return res;
}

async function handle(ctx, admin, route, body) {
  const { request, env } = ctx;
  const m = request.method, u = new URL(request.url), q = (k) => u.searchParams.get(k);
  try {
    if (route === 'me' && !admin.owner) await db(env, `ctcb_staff?email=eq.${encodeURIComponent(admin.email)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_login: new Date().toISOString() }) }).catch(() => {});
    if (route === 'me') return json({ ok: true, email: admin.email, name: admin.name, role: admin.role, roleName: (ROLES[admin.role] || {}).n, owner: !!admin.owner, perms: [...admin.perms], PERMS, ROLES: Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, { n: v.n, p: v.p }])) });

    if (route === 'backups') {
      if (m === 'GET') { const L = await bkList(env); return L ? json({ ok: true, items: L }) : json({ ok: false, error: 'nobucket', detail: 'مخزن النسخ الاحتياطية غير موجود بعد: شغّل supabase/phase4.sql' }, 503); }
      if (m === 'POST') return json({ ok: true, ...(await bkMake(env, admin.email)) });
    }
    if (route === 'backups/file' && m === 'GET') { const d = await bkOne(env, q('name')); return d ? json({ ok: true, doc: d }) : json({ ok: false, error: 'not found' }, 404); }
    if (route === 'analytics' || route === 'errors' || route === 'watch') return await statsRoutes(env, admin, route, request, body);
    if (route.startsWith('trainers/') || route.startsWith('live/')) return await trainerAdmin(ctx, admin, route, body);
    if (route.startsWith('edu/')) return await eduAdmin(ctx, admin, route, body);
    if (route === 'stats' && m === 'GET') {
      ctx.waitUntil(bkWeekly(env).catch(() => {}));
      ctx.waitUntil(hourly(env).catch(() => {}));
      const [rq, rv, ce] = await Promise.all([
        db(env, 'ctcb_requests?select=id,status'), db(env, 'ctcb_reviews?select=id,status'), db(env, 'ctcb_certs?select=code'),
      ]);
      const mem = await db(env, 'ctcb_members?select=id,subscribed,verified').catch(() => []);
      const fb = admin.perms.has('feedback') ? await db(env, 'ctcb_feedback?select=id,status').catch(() => []) : [];
      const po = admin.perms.has('library') ? await db(env, 'ctcb_orders?status=eq.pending&select=id').catch(() => []) : [];
      const te = admin.perms.has('content') ? await db(env, 'ctcb_trainer_edits?status=eq.pending&select=id').catch(() => []) : [];
      const tm = admin.perms.has('content') ? await db(env, 'ctcb_trainer_msgs?sender=eq.trainer&read_admin=eq.false&select=id').catch(() => []) : [];
      return json({ ok: true, pendingOrders: (po || []).length, trainerPending: (te || []).length + (tm || []).length, feedback: (fb || []).length, newFeedback: (fb || []).filter((x) => x.status === 'new').length, openRequests: rq.filter((r) => ['new', 'review', 'resp', 'info', 'docs'].includes(r.status || 'new')).length, requests: rq.length, newRequests: rq.filter((r) => ['new', 'resp'].includes(r.status || 'new')).length,
        reviews: rv.length, pendingReviews: rv.filter((r) => r.status === 'pending').length, certs: ce.length, members: (mem || []).filter((x) => x.verified).length, subscribers: (mem || []).filter((x) => x.verified && x.subscribed).length });
    }

    if (route === 'content') {
      if (m === 'GET') {
        const rows = (await db(env, 'ctcb_content?select=key,data,updated_at')).filter((r) => !PRIVATE[r.key] || can(admin, PRIVATE[r.key]));
        return json({ ok: true, content: Object.fromEntries(rows.map((r) => [r.key, r.data])), updated: Object.fromEntries(rows.map((r) => [r.key, r.updated_at])) });
      }
      if (m === 'PUT') {
        const b = await body(); const items = Array.isArray(b.items) ? b.items : [b];
        const denied = items.filter((x) => KEYS.includes(x.key) && !can(admin, keyPerm(x.key))).map((x) => x.key);
        if (denied.length) return json({ ok: false, error: 'forbidden', detail: 'لا تملك صلاحية تعديل: ' + denied.join('، ') }, 403);
        const rows = items.filter((x) => KEYS.includes(x.key) && x.data !== undefined).map((x) => ({ key: x.key, data: x.data, updated_at: new Date().toISOString() }));
        if (!rows.length) return json({ ok: false, error: 'invalid' }, 400);
        await db(env, 'ctcb_content', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        return json({ ok: true });
      }
      if (m === 'DELETE' && KEYS.includes(q('key')) && !can(admin, keyPerm(q('key')))) return json({ ok: false, error: 'forbidden' }, 403);
      if (m === 'DELETE' && KEYS.includes(q('key'))) { await db(env, `ctcb_content?key=eq.${q('key')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    // مرفقات الطلبات الخاصة (الشهادة وإثبات الهوية): رابط مؤقت للعرض، أو حذفها نهائياً
    if (route === 'reqfile') {
      const id = q('id'); if (!uuid(id)) return json({ ok: false, error: 'id' }, 400);
      const [r] = (await db(env, `ctcb_requests?id=eq.${id}&select=id,files,log`)) || [];
      if (!r) return json({ ok: false, error: 'not found' }, 404);
      const F = Array.isArray(r.files) ? r.files : [];
      if (m === 'GET') { const x = F[parseInt(q('i'), 10)]; if (!x || !x.priv || !x.path) return json({ ok: false, error: 'not found' }, 404); const url = await signedUrl(env, x.path, 900); return url ? json({ ok: true, url }) : json({ ok: false, error: 'store' }, 500); }
      if (m === 'DELETE') {
        const P = F.filter((x) => x.priv && x.path); await removePrivate(env, P.map((x) => x.path));
        const at = new Date().toISOString();
        await db(env, `ctcb_requests?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ files: F.map((x) => (x.priv ? { name: x.name, kind: x.kind, at: x.at, removed: at } : x)), log: [...(Array.isArray(r.log) ? r.log : []), { at, by: admin.email, act: 'note', msg: `حُذفت المرفقات الخاصة (${P.length})` }] }) });
        return json({ ok: true, removed: P.length });
      }
    }

    if (route === 'requests' || route === 'reviews') {
      const tb = route === 'requests' ? 'ctcb_requests' : 'ctcb_reviews';
      if (m === 'GET') return json({ ok: true, items: await db(env, `${tb}?select=*&order=created_at.desc&limit=1000`) });
      const b = m === 'PATCH' ? await body() : {};
      const id = m === 'DELETE' ? q('id') : b.id;
      if (!uuid(id)) return json({ ok: false, error: 'id' }, 400);
      if (m === 'DELETE') { await db(env, `${tb}?id=eq.${id}`, { method: 'DELETE' }); return json({ ok: true }); }
      if (m === 'PATCH') {
        const ok = route === 'requests' ? Object.keys(REQ_STATUS) : ['pending', 'approved'];
        if (!ok.includes(b.status)) return json({ ok: false, error: 'status' }, 400);
        if (route === 'requests') {
          // تغيير الحالة يُسجَّل في سجل الطلب (من، متى، من أي حالة إلى أي حالة)
          const [r] = (await db(env, `ctcb_requests?id=eq.${id}&select=*`)) || [];
          if (!r) return json({ ok: false, error: 'not found' }, 404);
          const entry = { at: new Date().toISOString(), by: admin.email, act: 'status', from: r.status || 'new', to: b.status };
          try { await db(env, `ctcb_requests?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: b.status, log: [...(Array.isArray(r.log) ? r.log : []), entry], updated_at: entry.at }) }); }
          catch (e) { await db(env, `ctcb_requests?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: b.status }) }); }
          return json({ ok: true, entry });
        }
        await db(env, `${tb}?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: b.status }) });
        return json({ ok: true });
      }
    }

    if (route === 'certs') {
      if (m === 'GET') return json({ ok: true, items: await db(env, 'ctcb_certs?select=*&order=created_at.desc&limit=5000') });
      if (m === 'PUT') {
        const b = await body();
        const r = { code: clean(b.code, 40).toUpperCase().replace(/[\/\\\s_]+/g, '-').replace(/-+/g, '-'), name: clean(b.name, 160), program: clean(b.program, 200), duration: clean(b.duration, 200), issued: /^\d{4}-\d{2}-\d{2}$/.test(b.issued || '') ? b.issued : null, note: (() => { const mt = cleanMeta(b.meta); const n = clean(certMeta(b.note).note, 400); return (n + (mt ? `\n@@${JSON.stringify(mt)}` : '')).trim(); })(), ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(b.email || '').trim()) ? { email: String(b.email).trim().toLowerCase().slice(0, 160) } : (b.old !== undefined && b.hadEmail ? { email: null } : {})), file: /^https:\/\/[^\s"'<>]+$/.test(b.file || '') ? String(b.file).slice(0, 500) : null };
        if (!/^[A-Z0-9-]{3,40}$/.test(r.code) || !r.name) return json({ ok: false, error: 'invalid' }, 400);
        if (b.old && b.old !== r.code) await db(env, `ctcb_certs?code=eq.${encodeURIComponent(b.old)}`, { method: 'DELETE' });
        await db(env, 'ctcb_certs', { method: 'POST', body: JSON.stringify(r), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        let mailed = false;
        if (b.notify && r.email) {
          const link = `${new URL(request.url).origin}/c/${encodeURIComponent(r.code)}`;
          const tr = /^ARC-TR-/.test(r.code);
          const hi = tr ? `الأستاذ/ة ${r.name}،\n\nيسعدنا في مركز الربى للتدريب وبناء القدرات أن نشكرك على تقديم البرنامج التدريبي «${r.program}»، وقد أصدرنا لك شهادة تقديم برنامج تدريبي موثقة.` : `${r.name}،\n\nنهنئك على إتمام البرنامج التدريبي «${r.program}» في مركز الربى للتدريب وبناء القدرات، وقد صدرت شهادتك الموثقة.`;
          mailed = await sendMail(env, { to: r.email, subject: tr ? 'شهادة تقديم برنامج تدريبي - مركز الربى' : 'شهادتك من مركز الربى للتدريب وبناء القدرات', text: `${hi}\n\nرقم التحقق: ${r.code}\nعرض الشهادة وتنزيلها (PDF) والتحقق منها:\n${link}\n\nيمكنك مشاركتها على لينكدإن ومنصات التواصل من الصفحة نفسها.\n\nمع خالص التحية،` });
        }
        return json({ ok: true, mailed });
      }
      if (m === 'DELETE') { await db(env, `ctcb_certs?code=eq.${encodeURIComponent(q('code') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    if (route === 'courses') {
      if (m === 'GET') return json({ ok: true, items: await db(env, 'ctcb_courses?select=*&order=sort.asc,created_at.desc') });
      if (m === 'PUT') {
        const b = await body();
        const id = String(b.id || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
        if (!id || !b.info || !Array.isArray(b.lessons)) return json({ ok: false, error: 'invalid' }, 400);
        // معرّف ثابت لكل درس: الدروس القديمة بلا معرّف تأخذ k+ترتيبها (كما يقرؤها نظام التقدّم) حتى لا يضيع تقدّم المتدربين
        const okLid = (v) => /^[a-z0-9]{4,12}$/.test(v || '') || /^k\d{1,3}$/.test(v || '');
        const used = new Set(b.lessons.map((l) => (l && okLid(l.id) ? l.id : null)).filter(Boolean));
        const lid = (l, k) => { if (l && okLid(l.id)) return l.id; let v = 'k' + k; if (used.has(v)) v = lessonId({}); used.add(v); return v; };
        const lessons = b.lessons.slice(0, 300).map((l, k) => { const qz = cleanQs(l.quiz); return { id: lid(l, k), t: [clean(l.t?.[0], 200), clean(l.t?.[1], 200)], url: /^https:\/\/[^\s"'<>]+$/.test(l.url || '') ? String(l.url).slice(0, 600) : '', kind: ['video', 'file', 'link'].includes(l.kind) ? l.kind : 'video', dur: clean(l.dur, 20), ...(/^https:\/\/[^\s"'<>]+$/.test(l.att || '') ? { att: String(l.att).slice(0, 600) } : {}), ...(/^https:\/\/[^\s"'<>]+$/.test(l.alt || '') ? { alt: String(l.alt).slice(0, 600), alL: ['ar', 'en', 'fr', 'zh'].includes(l.alL) ? l.alL : 'ar' } : {}), ...(l.soon ? { soon: true } : {}), ...(l.ro ? { ro: true } : {}), ...(qz.length ? { quiz: qz } : {}) }; });
        const row = { id, info: b.info, lessons, published: !!b.published, sort: parseInt(b.sort, 10) || 0, updated_at: new Date().toISOString() };
        if (b.exam !== undefined) row.exam = cleanExam(b.exam);
        // إن لم يُشغَّل ملف lms.sql بعد: نحفظ الكورس بدون إعدادات الاختبارات حتى لا يتعطل الحفظ
        const put = async (r) => { try { await db(env, 'ctcb_courses', { method: 'POST', body: JSON.stringify(r), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } }); return false; } catch (e) { if (r.exam === undefined) throw e; const { exam, ...r2 } = r; await db(env, 'ctcb_courses', { method: 'POST', body: JSON.stringify(r2), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } }); return true; } };
        let nolms = false;
        if (b.old && b.old !== id) {
          nolms = await put(row);
          await db(env, `ctcb_course_codes?course_id=eq.${encodeURIComponent(b.old)}`, { method: 'PATCH', body: JSON.stringify({ course_id: id }), headers: { Prefer: 'return=minimal' } });
          await db(env, `ctcb_enrollments?course_id=eq.${encodeURIComponent(b.old)}`, { method: 'PATCH', body: JSON.stringify({ course_id: id }), headers: { Prefer: 'return=minimal' } }).catch(() => {});
          await db(env, `ctcb_courses?id=eq.${encodeURIComponent(b.old)}`, { method: 'DELETE' });
        } else nolms = await put(row);
        return json({ ok: true, id, nolms });
      }
      if (m === 'DELETE') { await db(env, `ctcb_courses?id=eq.${encodeURIComponent(q('id') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    // المسجلون في كورس مسجل (من نموذج التسجيل) وإرسال كود الدخول لكل واحد على بريده
    // إرسال كود دخول الكورس بالبريد مع رابط الكورس وخطوات الدخول
    const mailCode = async (c, name, email, code) => {
      const esc = (v) => String(v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
      const title = (c.info && c.info.t && c.info.t[0]) || c.id, link = `${new URL(request.url).origin}/#course-${c.id}`;
      return sendMail(env, { to: email, kind: 'course-code', subject: `كود الدخول إلى كورس «${title}» - مركز الربى`,
        text: `${name || ''}،\n\nمرحباً بك في الكورس المسجل «${title}» في مركز الربى للتدريب وبناء القدرات.\n\nكود الدخول الخاص بك: ${code}\n\nخطوات الدخول:\n1) سجّل الدخول إلى حسابك في الموقع بهذا البريد (${email})، أو أنشئ حساباً مجانياً به إن لم يكن لديك حساب.\n2) افتح صفحة الكورس: ${link}\n3) اكتب الكود مرة واحدة، وبعدها يفتح الكورس من حسابك مباشرة.\n\nالكود خاص بك، فلا تشاركه مع غيرك.\n\nبالتوفيق،\nمركز الربى للتدريب وبناء القدرات`,
        html: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.9;color:#1b2b26"><p>${esc(name || '')}،</p><p>مرحباً بك في الكورس المسجل <b>«${esc(title)}»</b> في مركز الربى للتدريب وبناء القدرات.</p><p style="margin:18px 0">كود الدخول الخاص بك:<br><span style="display:inline-block;margin-top:6px;padding:10px 22px;border-radius:10px;background:#16362d;color:#fff;font-size:22px;letter-spacing:2px;font-family:monospace" dir="ltr">${esc(code)}</span></p><p><b>خطوات الدخول:</b><br>1) سجّل الدخول إلى حسابك في الموقع بهذا البريد (<span dir="ltr">${esc(email)}</span>)، أو أنشئ حساباً مجانياً به إن لم يكن لديك حساب.<br>2) افتح صفحة الكورس، ثم اكتب الكود مرة واحدة، وبعدها يفتح الكورس من حسابك مباشرة.</p><p><a href="${esc(link)}" style="display:inline-block;padding:10px 22px;border-radius:10px;background:#f5ad48;color:#16362d;text-decoration:none;font-weight:bold">فتح صفحة الكورس</a></p><p style="font-size:13px;color:#667">الكود خاص بك، فلا تشاركه مع غيرك.</p></div>` });
    };
    // حفظ البريد ووقت الإرسال على الكود (يحتاج عمودَي email و sent_at؛ إن لم يُشغَّل ملف SQL يُرسل البريد دون حفظهما)
    const markCode = async (code, email, sentOk) => { try { await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify({ email, ...(sentOk ? { sent_at: new Date().toISOString() } : {}) }), headers: { Prefer: 'return=minimal' } }); return true; } catch (e) { return false; } };
    const okMail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v || '').trim());

    // إرسال كود موجود (من جدول الأكواد) إلى بريد يكتبه المشرف بجانب اسم المتدرب
    // الملتحقون بالكورس: كل من سجّل في الكورس من زر «سجّل الآن» (حسابه في الموقع)، مع إرسال كود الدخول وقفله
    // كود الدخول العام الموحد للكورس: يُنشأ أو يُستبدل أو يُلغى (من دخل به يبقى ملتحقاً)
    // طريقة إصدار شهادات الكورس: تلقائياً عند الإتمام، أو يدوياً من نافذة «إصدار الشهادات»
    if (route === 'certauto' && m === 'POST') {
      const b = await body(), course = String(b.course || '');
      const [c] = (await db(env, `ctcb_courses?id=eq.${encodeURIComponent(course)}&select=id,exam`)) || [];
      if (!c) return json({ ok: false, error: 'course' }, 404);
      const exam = { ...(c.exam || {}), cauto: !!b.on };
      await db(env, `ctcb_courses?id=eq.${encodeURIComponent(course)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ exam, updated_at: new Date().toISOString() }) });
      return json({ ok: true, cauto: exam.cauto });
    }

    if (route === 'gcode' && m === 'POST') {
      const b = await body(), course = String(b.course || ''), code = String(b.code || '').trim().toUpperCase(), old = String(b.old || '').trim().toUpperCase();
      if (!/^[a-z0-9-]{2,80}$/.test(course) || (code && !/^[A-Z0-9-]{4,40}$/.test(code))) return json({ ok: false, error: 'invalid' }, 400);
      if (code) {
        const [ex] = (await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(code)}&select=code,course_id`)) || [];
        if (ex && ex.course_id !== course) return json({ ok: false, error: 'taken' }, 409);
        if (!ex) await db(env, 'ctcb_course_codes', { method: 'POST', body: JSON.stringify([{ code, course_id: course, name: 'كود عام موحد' }]), headers: { Prefer: 'return=minimal' } });
      }
      if (old && old !== code && /^[A-Z0-9-]{4,40}$/.test(old)) await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(old)}&course_id=eq.${encodeURIComponent(course)}`, { method: 'DELETE' }).catch(() => {});
      return json({ ok: true, code: code || null });
    }

    if (route === 'creg') {
      const genCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => A[x % A.length]).join('').replace(/(.{4})/, '$1-'); };
      if (m === 'GET') {
        const course = String(q('course') || '');
        if (!/^[a-z0-9-]{2,80}$/.test(course)) return json({ ok: false, error: 'invalid' }, 400);
        let rows = []; try { rows = (await db(env, `ctcb_requests?meta->>c=eq.${encodeURIComponent(course)}&select=id,name,phone,email,created_at,meta&order=created_at.desc&limit=2000`)) || []; } catch (e) { rows = []; }
        if (!rows.length) { try { rows = (await db(env, `ctcb_requests?select=id,name,phone,email,created_at,meta&order=created_at.desc&limit=2000`)) || []; } catch (e) { rows = []; } }
        rows = rows.filter((r) => r.meta && r.meta.c === course && r.email);
        const codes = (await db(env, `ctcb_course_codes?course_id=eq.${encodeURIComponent(course)}&select=*`)) || [];
        let enr = []; try { enr = (await db(env, `ctcb_enrollments?course_id=eq.${encodeURIComponent(course)}&select=email,code`)) || []; } catch (e) {}
        const seen = new Set(), items = [];
        for (const r of rows) {
          const em = String(r.email).toLowerCase(); if (seen.has(em)) continue; seen.add(em);
          const en = enr.find((x) => String(x.email || '').toLowerCase() === em);
          const cd = codes.find((x) => x.code === (en && en.code)) || codes.find((x) => x.code === r.meta.cc) || codes.find((x) => String(x.email || '').toLowerCase() === em);
          items.push({ id: r.id, name: r.name, phone: r.phone, email: r.email, at: r.created_at, code: cd ? cd.code : null, sent: (cd && cd.sent_at) || r.meta.ccat || null, locked: !!(cd && cd.locked), enrolled: !!en });
        }
        return json({ ok: true, items });
      }
      if (m === 'POST') {
        const b = await body();
        const [r] = (await db(env, `ctcb_requests?id=eq.${encodeURIComponent(String(b.req || ''))}&select=id,name,email,meta`)) || [];
        if (!r || !r.meta || !r.meta.c) return json({ ok: false, error: 'notfound' }, 404);
        const em = String(r.email || '').trim().toLowerCase();
        const codes = (await db(env, `ctcb_course_codes?course_id=eq.${encodeURIComponent(r.meta.c)}&select=*`)) || [];
        let en = null; try { [en] = (await db(env, `ctcb_enrollments?course_id=eq.${encodeURIComponent(r.meta.c)}&email=eq.${encodeURIComponent(em)}&select=code`)) || []; } catch (e) {}
        let cd = codes.find((x) => x.code === (en && en.code)) || codes.find((x) => x.code === r.meta.cc) || codes.find((x) => String(x.email || '').toLowerCase() === em);
        if (b.op === 'lock' || b.op === 'unlock') {
          if (!cd) return json({ ok: false, error: 'nocode' }, 400);
          try { await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(cd.code)}`, { method: 'PATCH', body: JSON.stringify({ locked: b.op === 'lock' }), headers: { Prefer: 'return=minimal' } }); }
          catch (e) { return json({ ok: false, error: 'sql' }, 400); }
          return json({ ok: true, locked: b.op === 'lock' });
        }
        if (!okMail(em)) return json({ ok: false, error: 'email' }, 400);
        const [c] = (await db(env, `ctcb_courses?id=eq.${encodeURIComponent(r.meta.c)}&select=id,info`)) || [];
        if (!c) return json({ ok: false, error: 'course' }, 404);
        if (!cd) {
          cd = { code: genCode() };
          const row = { code: cd.code, course_id: c.id, name: clean(r.name, 120) || null };
          try { await db(env, 'ctcb_course_codes', { method: 'POST', body: JSON.stringify([{ ...row, email: em }]), headers: { Prefer: 'return=minimal' } }); }
          catch (e) { await db(env, 'ctcb_course_codes', { method: 'POST', body: JSON.stringify([row]), headers: { Prefer: 'return=minimal' } }); }
        }
        if (cd.locked) return json({ ok: false, error: 'locked' }, 400);
        const sent = await mailCode(c, r.name, em, cd.code);
        await markCode(cd.code, em, sent);
        await db(env, `ctcb_requests?id=eq.${encodeURIComponent(r.id)}`, { method: 'PATCH', body: JSON.stringify({ meta: { ...r.meta, cc: cd.code, ...(sent ? { ccat: new Date().toISOString() } : {}) } }), headers: { Prefer: 'return=minimal' } });
        return json({ ok: true, code: cd.code, mailed: !!sent });
      }
    }

    if (route === 'codesend' && m === 'POST') {
      const b = await body(); const email = String(b.email || '').trim().toLowerCase();
      if (!okMail(email)) return json({ ok: false, error: 'email' }, 400);
      const [cd] = (await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(String(b.code || ''))}&select=*`)) || [];
      if (!cd) return json({ ok: false, error: 'notfound' }, 404);
      const [c] = (await db(env, `ctcb_courses?id=eq.${encodeURIComponent(cd.course_id)}&select=id,info`)) || [];
      if (!c) return json({ ok: false, error: 'course' }, 404);
      const name = clean(b.name, 120) || cd.name || '';
      if (name && name !== cd.name) await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(cd.code)}`, { method: 'PATCH', body: JSON.stringify({ name }), headers: { Prefer: 'return=minimal' } }).catch(() => {});
      const sent = await mailCode(c, name, email, cd.code);
      const saved = await markCode(cd.code, email, sent);
      return json({ ok: true, mailed: !!sent, saved });
    }

    if (route === 'codes') {
      if (m === 'GET') return json({ ok: true, items: await db(env, `ctcb_course_codes?course_id=eq.${encodeURIComponent(q('course') || '')}&select=*&order=created_at.desc`) });
      if (m === 'POST') {
        const b = await body(); const course = String(b.course || '');
        const names = Array.isArray(b.names) && b.names.length ? b.names.slice(0, 500) : Array(Math.min(500, Math.max(1, parseInt(b.n, 10) || 1))).fill('');
        const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const gen = () => { const r = crypto.getRandomValues(new Uint8Array(8)); return Array.from(r, (x) => A[x % A.length]).join('').replace(/(.{4})/, '$1-'); };
        // كل سطر: الاسم، ويمكن إضافة البريد بعده (محمد أحمد, m@x.com) ليُحفظ مع الكود ويُرسل له لاحقاً
        const rows = names.map((nm) => { const e = (String(nm).match(/[^\s,،;<>]+@[^\s,،;<>]+\.[^\s,،;<>]+/) || [''])[0].toLowerCase(); const n = clean(String(nm).replace(e, '').replace(/[<>,،;]+/g, ' '), 120); return { code: gen(), course_id: course, name: n || null, ...(e ? { email: e } : {}) }; });
        try { await db(env, 'ctcb_course_codes', { method: 'POST', body: JSON.stringify(rows), headers: { Prefer: 'return=minimal' } }); }
        catch (e) { if (!rows.some((r) => r.email)) throw e; await db(env, 'ctcb_course_codes', { method: 'POST', body: JSON.stringify(rows.map(({ email, ...r }) => r)), headers: { Prefer: 'return=minimal' } }); }
        return json({ ok: true, items: rows });
      }
      if (m === 'DELETE') { await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(q('code') || '')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    if (route === 'requests/reply' && m === 'POST') return await reqReply(env, admin, await body(), request);
    if (route === 'staff' || route === 'audit') return await staffRoutes(env, admin, route, m, u, body, request);
    if (route.startsWith('mail/')) return await mailRoutes(env, admin, route, m, u, body);
    if (route === 'translate' && m === 'POST') return await translate(env, await body());
    if (route === 'notifs' && m === 'GET') return await notifs(env, admin, u);
    if (route === 'feedback') return await feedbackRoutes(env, admin, m, u, body);
    if (route === 'lib/orders') return await ordersAdmin(env, admin, request, body);
    if (route === 'contests' || route === 'contest-entries') return await contestsAdmin(env, admin, request, route, body);
    if (route === 'lib/upload' && m === 'POST') {
      // ملف الكتاب يُرفع إلى المخزن الخاص ولا يملك رابطاً عاماً
      const f = (await request.formData()).get('file');
      if (!f || typeof f === 'string') return json({ ok: false, error: 'file' }, 400);
      if (f.type !== 'application/pdf') return json({ ok: false, error: 'type', detail: 'ملف الكتاب يجب أن يكون PDF' }, 400);
      if (f.size > 100 * 1024 * 1024) return json({ ok: false, error: 'size', detail: 'الحد 100MB' }, 400);
      const rnd = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join('');
      return json({ ok: true, path: await uploadPrivate(env, `books/${rnd}.pdf`, await f.arrayBuffer(), 'application/pdf'), size: f.size });
    }

    // تقدّم المتدربين في الكورسات المسجلة ونتائج اختباراتهم
    if (route === 'enrollments') {
      if (m === 'GET') {
        let items;
        try { items = await db(env, `ctcb_enrollments?select=*${q('course') ? `&course_id=eq.${encodeURIComponent(q('course'))}` : ''}&order=updated_at.desc&limit=5000`); }
        catch (e) { return json({ ok: false, error: 'nolms' }, 503); }
        const cache = {}, out = [];
        for (const e of items || []) {
          const c = cache[e.course_id] || (cache[e.course_id] = await loadCourse(env, e.course_id, false));
          if (!c) continue; const st = state(c, e);
          out.push({ ...e, st: { pct: st.pct, complete: st.complete, les: st.les.map((x, k) => ({ ...x, t: c.lessons[k].t })), fin: st.fin } });
        }
        return json({ ok: true, items: out });
      }
      if (m === 'PATCH') {
        const b = await body(); if (!uuid(b.id)) return json({ ok: false, error: 'id' }, 400);
        const [e] = (await db(env, `ctcb_enrollments?id=eq.${b.id}&select=*`)) || []; if (!e) return json({ ok: false, error: 'not found' }, 404);
        const P = e.progress || {}, up = {};
        // إعادة المحاولات: لاختبار محاضرة أو النهائي، دون حذف ما اجتازه
        if (b.reset === 'F') { if (P.F && !P.F.p) P.F = { ...P.F, n: 0 }; up.progress = P; }
        else if (typeof b.reset === 'string' && /^[a-z0-9]{1,12}$/.test(b.reset)) { P.L = P.L || {}; if (P.L[b.reset] && !P.L[b.reset].p) P.L[b.reset] = { ...P.L[b.reset], n: 0 }; up.progress = P; }
        // إصدار شهادة الكورس لمن أكمل المحاضرات واجتاز الاختبارات والاختبار النهائي، مع إبلاغه بالبريد
        if (b.cert) { const c = await loadCourse(env, e.course_id, false); const st = c ? state(c, e) : null;
          if (!c || !(st.complete || e.status === 'completed')) return json({ ok: false, error: 'notcomplete' }, 400);
          if (!e.cert_code) { const code = await issueCert(env, e, c); if (!code) return json({ ok: false, error: 'cert' }, 500); up.cert_code = code;
            if (e.status !== 'completed') { up.status = 'completed'; up.completed_at = new Date().toISOString(); }
            const title = (c.info.t || [])[0] || c.id, link = `${new URL(request.url).origin}/c/${code}`;
            await sendMail(env, { to: e.email, subject: `شهادة إتمام كورس «${title}» - مركز الربى`, text: `${e.name || ''}،\n\nنهنئك على إتمام الكورس المسجل «${title}» واجتياز اختباراته في مركز الربى للتدريب وبناء القدرات.\n\nصدرت شهادتك برقم ${code}، ويمكنك عرضها وتحميلها من الرابط:\n${link}\n\nبالتوفيق،\nمركز الربى للتدريب وبناء القدرات` }).catch(() => {}); } }
        if (!Object.keys(up).length) return json({ ok: false, error: 'invalid' }, 400);
        await db(env, `ctcb_enrollments?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...up, updated_at: new Date().toISOString() }) });
        return json({ ok: true, ...up });
      }
      if (m === 'DELETE' && uuid(q('id'))) { await db(env, `ctcb_enrollments?id=eq.${q('id')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    // تقييمات الدورات والمدربين من المتدربين المسجلين
    if (route === 'ratings') {
      if (m === 'GET') { try { return json({ ok: true, items: await db(env, 'ctcb_ratings?select=*&order=created_at.desc&limit=10000') }); } catch (e) { return json({ ok: false, error: 'nolms' }, 503); } }
      if (m === 'PATCH') { const b = await body(); if (!uuid(b.id) || !['visible', 'hidden'].includes(b.status)) return json({ ok: false, error: 'invalid' }, 400); await db(env, `ctcb_ratings?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: b.status }) }); return json({ ok: true }); }
      if (m === 'DELETE' && uuid(q('id'))) { await db(env, `ctcb_ratings?id=eq.${q('id')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }

    // الكوادر والسير الذاتية: الأصلية التي رفعها العضو + النسخة المحدثة وفق ATS
    if (route === 'cvs') {
      if (m === 'GET' && !q('id')) {
        const rows = (await db(env, 'ctcb_members?select=id,email,name,cc,phone,data,created_at&order=created_at.desc&limit=10000')) || [];
        return json({ ok: true, items: rows.filter((r) => r.data && r.data.cv).map((r) => { const cv = r.data.cv; return { id: r.id, name: r.name, email: r.email, phone: r.phone ? `${r.cc || ''}${r.phone}` : '', orig: cv.orig ? { name: cv.orig.name, at: cv.orig.at, size: cv.orig.size } : null, ats: cv.ats ? { pub: !!cv.ats.pub, at: cv.ats.at || null, by: cv.ats.by || '' } : null }; }) });
      }
      if (m === 'GET' && uuid(q('id'))) {
        const [r] = (await db(env, `ctcb_members?id=eq.${q('id')}&select=id,email,name,cc,phone,data`)) || [];
        if (!r) return json({ ok: false, error: 'not found' }, 404);
        const cv = (r.data && r.data.cv) || {};
        const url = cv.orig ? await signedUrl(env, cv.orig.path, 1800).catch(() => null) : null;
        return json({ ok: true, member: { id: r.id, name: r.name, email: r.email, phone: r.phone ? `${r.cc || ''}${r.phone}` : '' }, orig: cv.orig ? { name: cv.orig.name, at: cv.orig.at, size: cv.orig.size, url } : null, ats: cv.ats || null });
      }
      if (m === 'PUT') {
        const b = await body(); if (!uuid(b.id) || !b.ats || typeof b.ats !== 'object') return json({ ok: false, error: 'invalid' }, 400);
        const [r] = (await db(env, `ctcb_members?id=eq.${b.id}&select=id,email,name,data`)) || [];
        if (!r) return json({ ok: false, error: 'not found' }, 404);
        const data = r.data || {}, cv = data.cv || {};
        const x = b.ats, T = (v, n) => clean(v, n || 200), L = (v, n, k) => (Array.isArray(v) ? v : []).slice(0, n).map(k).filter((o) => Object.values(o).some((y) => (Array.isArray(y) ? y.length : y)));
        const lines = (v, n) => String(v || '').split(/\n+/).map((y) => clean(y, 400)).filter(Boolean).slice(0, n || 30).join('\n');
        const ats = { lang: x.lang === 'en' ? 'en' : 'ar', name: T(x.name, 120), title: T(x.title, 160), phone: T(x.phone, 40), email: T(x.email, 160), city: T(x.city, 120), links: lines(x.links, 5), summary: String(x.summary || '').slice(0, 1500).replace(/<[^>]*>/g, '').trim(),
          exp: L(x.exp, 15, (e) => ({ role: T(e.role), org: T(e.org), place: T(e.place, 120), from: T(e.from, 30), to: T(e.to, 30), pts: lines(e.pts, 12) })),
          edu: L(x.edu, 8, (e) => ({ deg: T(e.deg), org: T(e.org), place: T(e.place, 120), from: T(e.from, 30), to: T(e.to, 30), note: lines(e.note, 6) })),
          skills: lines(x.skills, 40), certs: L(x.certs, 30, (e) => ({ t: T(e.t), org: T(e.org, 160), date: T(e.date, 30) })), langs: L(x.langs, 8, (e) => ({ l: T(e.l, 60), lv: T(e.lv, 60) })), extra: lines(x.extra, 12),
          pub: !!b.pub, at: new Date().toISOString(), by: admin.name || admin.email || '' };
        if (!ats.name) return json({ ok: false, error: 'name' }, 400);
        if (ats.pub && !cv.orig) return json({ ok: false, error: 'orig' }, 409);
        const firstPub = ats.pub && !(cv.ats && cv.ats.pub);
        cv.ats = ats;
        await db(env, `ctcb_members?id=eq.${r.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: { ...data, cv } }) });
        if (ats.pub && b.notify !== false) { try { const o = new URL(request.url).origin;
          await sendMail(env, { to: r.email, subject: firstPub ? 'سيرتك الذاتية المحدثة جاهزة · مركز الربى' : 'تم تحديث سيرتك الذاتية · مركز الربى', text: `مرحباً ${r.name}،\n\n${firstPub ? 'جهّز فريق مركز الربى نسخة محدثة من سيرتك الذاتية متوافقة مع أنظمة تتبع المتقدمين (ATS).' : 'حدّث فريق مركز الربى سيرتك الذاتية المتوافقة مع أنظمة ATS.'}\nيمكنك معاينتها وتنزيلها بصيغة PDF أو Word من حسابك:\n${o}/#account\n\nبالتوفيق،\nمركز الربى للتدريب وبناء القدرات` }); } catch (e) {} }
        return json({ ok: true });
      }
    }

    if (route === 'members') {
      if (m === 'GET') return json({ ok: true, items: await db(env, 'ctcb_members?select=id,email,name,cc,phone,subscribed,verified,data,created_at,last_login&order=created_at.desc&limit=10000') });
      if (m === 'PATCH') {
        const b = await body(), up = {};
        if (!uuid(b.id)) return json({ ok: false, error: 'invalid' }, 400);
        if (b.subscribed !== undefined) up.subscribed = !!b.subscribed;
        if (b.data && typeof b.data === 'object') {
          const lst = (a) => (Array.isArray(a) ? a : []).slice(0, 200).map((x) => ({ t: clean(x.t, 200), date: clean(x.date, 20), note: clean(x.note, 300) })).filter((x) => x.t);
          const [cur] = (await db(env, `ctcb_members?id=eq.${b.id}&select=data`)) || [];
          up.data = { ...((cur && cur.data) || {}), done: lst(b.data.done), booked: lst(b.data.booked), note: clean(b.data.note, 1000) };
        }
        if (b.name !== undefined) up.name = clean(b.name, 120);
        await db(env, `ctcb_members?id=eq.${b.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(up) });
        return json({ ok: true });
      }
      if (m === 'DELETE' && uuid(q('id'))) { await db(env, `ctcb_members?id=eq.${q('id')}`, { method: 'DELETE' }); return json({ ok: true }); }
    }
    if (route === 'newsletter') {
      if (m === 'GET') return json({ ok: true, items: await db(env, 'ctcb_newsletters?select=*&order=created_at.desc&limit=100').catch(() => []) });
      if (m === 'POST') {
        const b = await body(), subject = clean(b.subject, 200), text = String(b.body || '').replace(/\u0000/g, '').slice(0, 20000).trim();
        if (!subject || !text) return json({ ok: false, error: 'invalid' }, 400);
        const origin = new URL(request.url).origin;
        const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const mk = async (to, name) => {
          const link = `${origin}/api/account/unsub?e=${encodeURIComponent(to)}&s=${await hmac(env, 'unsub:' + to)}`;
          const body1 = text.replace(/\{name\}/g, name || '');
          const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:620px;margin:auto;color:#1d2b26;line-height:1.8"><div style="background:#16362d;color:#f5ad48;padding:14px 20px;border-radius:12px 12px 0 0;font-weight:bold">مركز الربى للتدريب وبناء القدرات</div><div style="border:1px solid #e3e0d6;border-top:0;padding:20px;border-radius:0 0 12px 12px;white-space:pre-line">${esc(body1).replace(/(https:\/\/[^\s<]+)/g, '<a href="$1" style="color:#b8873f">$1</a>')}</div><p style="font-size:12px;color:#888;text-align:center">وصلتك هذه الرسالة لاشتراكك في نشرة موقع alrubactcb.com · <a href="${link}" style="color:#888">إلغاء الاشتراك</a></p></div>`;
          return { to, subject, text: body1 + `\n\n—\nلإلغاء الاشتراك: ${link}`, html, headers: { 'List-Unsubscribe': `<${link}>` } };
        };
        if (b.test) return json({ ok: true, sent: (await sendMail(env, { ...(await mk(admin.email, 'المدير')), to: admin.email })) ? 1 : 0, test: true });
        const subs = await db(env, 'ctcb_members?select=email,name&verified=eq.true&subscribed=eq.true&limit=10000');
        const mails = []; for (const x of subs || []) mails.push(await mk(x.email, x.name));
        const sent = mails.length ? await sendBatch(env, mails) : 0;
        await db(env, 'ctcb_newsletters', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ subject, body: text, sent }) }).catch(() => {});
        return json({ ok: true, sent, total: mails.length });
      }
    }
    if (route === 'reminders') {
      if (m === 'GET') { const { jobs, off } = await remPlan(env, request); return json({ ok: true, off: !!off, jobs: jobs.map((j) => ({ type: j.type, email: j.email, name: j.name, prog: j.prog, date: j.date })) }); }
      if (m === 'POST') return json({ ok: true, ...(await remRun(env, request)) });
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
