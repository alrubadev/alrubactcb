// الكورسات المسجلة: GET قائمة عامة بلا روابط، POST فتح كورس بكود الدخول
import { json, db, clean } from '../_lib.js';

export async function onRequestGet({ env }) {
  try {
    let rows;
    try { rows = await db(env, 'ctcb_courses?published=eq.true&select=id,info,lessons,sort,exam&order=sort.asc,created_at.desc'); }
    catch (e) { rows = await db(env, 'ctcb_courses?published=eq.true&select=id,info,lessons,sort&order=sort.asc,created_at.desc'); }
    return new Response(JSON.stringify({ ok: true, courses: (rows || []).map((r) => ({
      id: r.id, info: r.info || {},
      // lms: الكورس يعمل بنظام الاختبارات والتسلسل (يتطلب حساباً)، fq: عدد أسئلة الاختبار النهائي في البنك
      ...(r.exam && r.exam.on ? { lms: { n: (r.lessons || []).filter((l) => Array.isArray(l.quiz) && l.quiz.length).length, f: Array.isArray(r.exam.q) && r.exam.q.length > 0, cert: r.exam.cert !== false } } : {}),
      lessons: (r.lessons || []).map((l) => ({ t: l.t, kind: l.kind || 'video', dur: l.dur || '', ...(l.soon ? { soon: 1 } : {}), ...(l.att ? { att: 1 } : {}), ...(r.exam && r.exam.on && Array.isArray(l.quiz) && l.quiz.length ? { q: 1 } : {}) })),
    })) }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' } });
  } catch (e) { return json({ ok: true, courses: [] }); }
}

export async function onRequestPost({ request, env }) {
  let b = {};
  try { b = await request.json(); } catch (e) {}
  const id = clean(b.id, 80), code = clean(b.code, 40).toUpperCase().replace(/\s+/g, '');
  if (!/^[a-z0-9-]{2,80}$/.test(id) || !/^[A-Z0-9-]{4,40}$/.test(code)) return json({ ok: false, error: 'invalid' }, 400);
  await new Promise((r) => setTimeout(r, 400)); // إبطاء محاولات التخمين
  try {
    const [c] = await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(code)}&course_id=eq.${encodeURIComponent(id)}&select=code,uses`);
    if (!c) return json({ ok: false, error: 'code' }, 403);
    let course;
    try { [course] = await db(env, `ctcb_courses?id=eq.${encodeURIComponent(id)}&published=eq.true&select=lessons,exam`); }
    catch (e) { [course] = await db(env, `ctcb_courses?id=eq.${encodeURIComponent(id)}&published=eq.true&select=lessons`); }
    if (!course) return json({ ok: false, error: 'course' }, 404);
    // كورس بنظام الاختبارات: يُفتح بالحساب فقط حتى تُحفظ نتائج المتدرب ويُطبّق التسلسل
    if (course.exam && course.exam.on) return json({ ok: false, error: 'login' }, 403);
    await db(env, `ctcb_course_codes?code=eq.${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify({ uses: (c.uses || 0) + 1, last_used: new Date().toISOString() }), headers: { Prefer: 'return=minimal' } });
    return json({ ok: true, lessons: (course.lessons || []).map(({ quiz, ...l }) => (l.soon ? { ...l, url: '', att: '' } : l.ro ? { ...l, ...(l.kind === 'file' || /\.pdf($|\?)/i.test(l.url || '') ? { url: '' } : {}), att: '', alt: '', ro: 1 } : l)) });
  } catch (e) { return json({ ok: false, error: 'server' }, 500); }
}
