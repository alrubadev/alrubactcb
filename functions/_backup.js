// النسخ الاحتياطي التلقائي: نسخة أسبوعية كاملة (محتوى الموقع + جداول الطلبات والأعضاء والشهادات والمكتبة والمسابقات)
// تُحفظ مضغوطة في مخزن خاص ctcb-backup، وتُحتفظ آخر 12 نسخة، وتُنزَّل أو يُستعاد محتواها من لوحة التحكم
import { db } from './_lib.js';

const BUCKET = 'ctcb-backup', KEEP = 12, EVERY = 7 * 864e5;
const TABLES = ['ctcb_requests', 'ctcb_members', 'ctcb_certs', 'ctcb_courses', 'ctcb_course_codes', 'ctcb_enrollments', 'ctcb_ratings', 'ctcb_reviews', 'ctcb_feedback', 'ctcb_staff', 'ctcb_orders', 'ctcb_contests', 'ctcb_contest_entries', 'ctcb_newsletters', 'ctcb_watch', 'ctcb_edu_students', 'ctcb_edu_courses', 'ctcb_edu_enroll', 'ctcb_edu_exams', 'ctcb_edu_attempts', 'ctcb_edu_att', 'ctcb_edu_subs', 'ctcb_edu_marks', 'ctcb_edu_certs', 'ctcb_edu_notifs'];
const HIDE = { ctcb_members: ['code_hash', 'code_exp', 'code_tries', 'code_sent_at'] };
const base = (env) => String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const hdr = (env) => { const k = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim(); return { apikey: k, ...(k.startsWith('sb_') ? {} : { Authorization: `Bearer ${k}` }) }; };

async function all(env, tb) {
  const out = [];
  for (let off = 0; off < 200000; off += 1000) {
    let rows; try { rows = await db(env, `${tb}?select=*&limit=1000&offset=${off}`); } catch (e) { return out.length ? out : null; }
    if (!Array.isArray(rows)) break; out.push(...rows); if (rows.length < 1000) break;
  }
  return out;
}

export async function list(env) {
  const r = await fetch(`${base(env)}/storage/v1/object/list/${BUCKET}`, { method: 'POST', headers: { ...hdr(env), 'content-type': 'application/json' }, body: JSON.stringify({ prefix: 'auto', limit: 100, offset: 0, sortBy: { column: 'name', order: 'desc' } }) });
  if (!r.ok) return null;
  const j = await r.json().catch(() => []);
  return (Array.isArray(j) ? j : []).filter((x) => /\.json\.gz$/.test(x.name || '')).map((x) => ({ name: x.name, size: (x.metadata && x.metadata.size) || 0, at: x.created_at || '' })).sort((a, b) => (a.name < b.name ? 1 : -1));
}

export async function make(env, by) {
  const content = {};
  for (const r of (await db(env, 'ctcb_content?select=key,data,updated_at')) || []) content[r.key] = r.data;
  const tables = {};
  for (const tb of TABLES) { const rows = await all(env, tb); if (rows) tables[tb] = HIDE[tb] ? rows.map((x) => { const y = { ...x }; for (const k of HIDE[tb]) delete y[k]; return y; }) : rows; }
  const doc = { site: 'alrubactcb.com', kind: 'full', exported: new Date().toISOString(), by: by || 'auto', content, tables };
  const gz = await new Response(new Blob([JSON.stringify(doc)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const name = `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json.gz`;
  const up = await fetch(`${base(env)}/storage/v1/object/${BUCKET}/auto/${name}`, { method: 'POST', headers: { ...hdr(env), 'content-type': 'application/gzip', 'x-upsert': 'true' }, body: gz });
  if (!up.ok) throw new Error('upload ' + up.status);
  // الاحتفاظ بآخر 12 نسخة فقط
  const L = (await list(env)) || [];
  const old = L.slice(KEEP).map((x) => `auto/${x.name}`);
  if (old.length) await fetch(`${base(env)}/storage/v1/object/${BUCKET}`, { method: 'DELETE', headers: { ...hdr(env), 'content-type': 'application/json' }, body: JSON.stringify({ prefixes: old }) }).catch(() => {});
  return { name, size: gz.byteLength, counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), keys: Object.keys(content).length };
}

// تُستدعى من التذكيرات اليومية ومن فتح لوحة التحكم: تنشئ نسخة إذا مضى أسبوع على آخر نسخة
export async function weekly(env) {
  const L = await list(env); if (!L) return { skipped: 'nobucket' };
  const last = L[0] && Date.parse(L[0].name.slice(0, 10) + 'T' + L[0].name.slice(11, 16).replace('-', ':') + ':00Z');
  if (last && Date.now() - last < EVERY) return { skipped: 'recent', last: L[0].name };
  return { made: await make(env, 'auto') };
}

export async function fetchOne(env, name) {
  if (!/^[\w-]+\.json\.gz$/.test(name || '')) return null;
  const r = await fetch(`${base(env)}/storage/v1/object/${BUCKET}/auto/${name}`, { headers: hdr(env) });
  if (!r.ok) return null;
  return JSON.parse(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text());
}
