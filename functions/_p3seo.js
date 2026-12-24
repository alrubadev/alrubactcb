// صفحات حقيقية للبوابات الجديدة: /scholarships و/study-abroad و/library و/works و/contest
// كل رابط يفتح مباشرة ويُفهرس ويُشارك بعنوان ووصف وصورة خاصة به، ثم يكمل الموقع عمله عادياً
import { db, numberBooks } from './_lib.js';
import { render, esc, pair, clip, SITE, ORG } from './_seo.js';

const SLUG = { sc: { in: 'india', cn: 'china', tr: 'turkey', sa: 'saudi-arabia', isdb: 'isdb', hu: 'hungary', bn: 'brunei', em: 'erasmus-mundus' }, pv: { cn: 'china', in: 'india', tr: 'turkey' } };
const LIBCATS = [['engineering', 'الكتب الهندسية', 'Engineering books'], ['management', 'كتب الإدارة والأعمال', 'Management & business'], ['computing', 'كتب الحاسوب وتقنية المعلومات', 'Computing & IT'], ['research', 'كتب البحث العلمي', 'Scientific research']].map(([id, a, e]) => ({ id, n: [a, e] }));
const WKCATS = [['courses', 'الكورسات المنفذة', 'Delivered courses'], ['websites', 'المواقع الإلكترونية المصممة', 'Websites designed'], ['partnerships', 'الشراكات', 'Partnerships'], ['studies', 'الدراسات التي تمت', 'Completed studies'], ['research', 'الأبحاث المنشورة', 'Published research'], ['awards', 'الجوائز المقدمة', 'Awards']].map(([id, a, e]) => ({ id, n: [a, e] }));
const ok = (s) => /^[a-z0-9-]{1,80}$/.test(s || '');
const list = (L) => `<ul>${L.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
const crumbs = (L) => ({ '@type': 'BreadcrumbList', itemListElement: L.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: SITE + u })) });

async function content(env, request, keys) {
  const C = {};
  try { for (const r of (await db(env, `ctcb_content?select=key,data&key=in.(${keys.join(',')})`)) || []) C[r.key] = r.data; } catch (e) {}
  if (keys.includes('SCH') && !(C.SCH && Array.isArray(C.SCH.sc))) {
    try { const r = await env.ASSETS.fetch(new URL('/data/defaults.json', request.url)); const D = r.ok ? await r.json() : {}; C.SCH = { ...(D.SCH || {}), ...(C.SCH || {}) }; } catch (e) {}
  }
  return C;
}

export async function scholarships(ctx, kind, rest) {
  const { env, request } = ctx;
  if (rest.length > 1 || (rest[0] && !ok(rest[0]))) return env.ASSETS.fetch(request);
  const C = await content(env, request, ['SCH']), S = C.SCH || {};
  const L = (Array.isArray(S[kind]) ? S[kind] : []).filter((b) => b && b.on !== false && b.n);
  const base = kind === 'sc' ? '/scholarships' : '/study-abroad';
  if (kind === 'pv' && S.pvClosed) { const mt = pair(S.pvMt) || 'بوابة الدراسة على النفقة الخاصة مغلقة حالياً', md = pair(S.pvMd) || 'لم نبدأ استقبال طلبات الدراسة على النفقة الخاصة بعد، وسنعلن عن فتح البوابة قريباً.'; return render(env, request, { path: base, title: 'بوابة الدراسة على النفقة الخاصة', desc: clip(md), img: (S.bg && S.bg.pv) || '', type: 'website', body: `<article><h1>بوابة الدراسة على النفقة الخاصة</h1><h2>${esc(mt)}</h2><p>${esc(md)}</p></article>`, ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'بوابة الدراسة على النفقة الخاصة', url: SITE + base } }); }
  const portal = kind === 'sc' ? ['بوابة المنح الدراسية', 'منح ممولة كلياً أو جزئياً من الحكومات والجامعات والجهات المانحة: الصينية والهندية والسعودية والتركية وغيرها، مع مساعدة المركز في تجهيز ملف التقديم.'] : ['بوابة الدراسة على النفقة الخاصة', 'القبول المباشر في جامعات معترف بها في الصين والهند وتركيا وغيرها: الشروط والمستندات والرسوم وتقديم الطلب.'];
  if (!rest[0]) {
    const body = `<article><h1>${esc(portal[0])}</h1><p>${esc(portal[1])}</p>${list(L.map((b) => pair(b.n)))}${L.map((b) => `<a href="${base}/${esc(b.slug || SLUG[kind][b.id] || b.id)}">${esc(pair(b.n))}</a>`).join(' ')}</article>`;
    return render(env, request, { path: base, title: portal[0], desc: clip(portal[1]), img: (S.bg && S.bg[kind]) || '', type: 'website', body, ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: portal[0], url: SITE + base, provider: ORG, breadcrumb: crumbs([['الرئيسية', '/'], [portal[0], base]]) } });
  }
  const b = L.find((x) => (x.slug || SLUG[kind][x.id] || x.id) === rest[0] || x.id === rest[0]);
  if (!b) return render(env, request, { path: base, title: portal[0], desc: clip(portal[1]), type: 'website', status: 404, body: `<p>الصفحة غير موجودة</p>`, ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: portal[0] } });
  const slug = b.slug || SLUG[kind][b.id] || b.id, title = pair(b.n);
  const cond = (b.cond || []).map((x) => pair(x).replace(/^##\s*/, ''));
  const desc = clip(`${pair(b.d)} ${cond.slice(0, 2).join(' ')}`);
  const body = `<article><h1>${esc(title)}</h1><p>${esc(pair(b.d))}</p>${cond.length ? `<h2>الشروط</h2>${list(cond)}` : ''}${(b.apply || []).length ? `<h2>التقديم</h2>${list(b.apply.map((x) => pair(x)))}` : ''}${(b.docs || []).length ? `<h2>المستندات</h2>${list(b.docs.map((x) => pair(x).replace(/^##\s*/, '')))}` : ''}${(b.fees || []).length ? `<h2>الرسوم الدراسية</h2>${list(b.fees.map((x) => pair(x)))}` : ''}</article>`;
  return render(env, request, { path: `${base}/${slug}`, title, desc, img: b.img || (S.bg && S.bg[kind]) || '', body, type: 'article', ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url: `${SITE}${base}/${slug}`, publisher: ORG, breadcrumb: crumbs([['الرئيسية', '/'], [portal[0], base], [title, `${base}/${slug}`]]) } });
}

export async function library(ctx, rest) {
  const { env, request } = ctx;
  const C = await content(env, request, ['LIB']), LB = numberBooks(C.LIB || {});
  const cats = Array.isArray(LB.cats) && LB.cats.length ? LB.cats : LIBCATS;
  const books = (Array.isArray(LB.books) ? LB.books : []).filter((b) => b && b.id && b.st !== 'draft');
  const slug = (b) => b.slug || b.id, NM = 'المكتبة الإلكترونية';
  const intro = 'كتب ومراجع مختارة في الهندسة والإدارة والحاسوب والبحث العلمي من مركز الربى للتدريب وبناء القدرات: اقرأ داخل الموقع، وحمّل الكتب المتاحة، واشترِ الكتب المدفوعة.';
  if (!rest.length) return render(env, request, { path: '/library', title: NM, desc: clip(intro), img: (LB.cfg && LB.cfg.bg) || '', type: 'website', body: `<article><h1>${NM}</h1><p>${esc(intro)}</p>${cats.map((c) => `<a href="/library/${esc(c.id)}">${esc(pair(c.n))}</a>`).join(' ')}${list(books.slice(0, 50).map((b) => pair(b.t)))}</article>`, ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: NM, url: SITE + '/library', provider: ORG } });
  if (rest.length === 1 && ok(rest[0])) {
    const c = cats.find((x) => x.id === rest[0]);
    if (!c) return render(env, request, { path: '/library', title: NM, desc: clip(intro), type: 'website', status: 404, body: '<p>الصفحة غير موجودة</p>', ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: NM } });
    const L = books.filter((b) => b.cat === c.id), title = pair(c.n);
    return render(env, request, { path: '/library/' + c.id, title: `${title} | ${NM}`, desc: clip(`${pair(c.d) || title}. ${L.slice(0, 6).map((b) => pair(b.t)).join('، ')}`), type: 'website', body: `<article><h1>${esc(title)}</h1>${list(L.map((b) => pair(b.t)))}${L.map((b) => `<a href="/library/book/${esc(slug(b))}">${esc(pair(b.t))}</a>`).join(' ')}</article>`, ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: SITE + '/library/' + c.id, breadcrumb: crumbs([['الرئيسية', '/'], [NM, '/library'], [title, '/library/' + c.id]]) } });
  }
  if (rest.length === 2 && rest[0] === 'book' && ok(rest[1])) {
    const b = books.find((x) => slug(x) === rest[1] || x.id === rest[1]);
    if (!b) { const n = books.find((x) => (x.al || []).includes(rest[1])); if (n) return Response.redirect(new URL('/library/book/' + slug(n), request.url).toString(), 301); }
    if (!b) return render(env, request, { path: '/library', title: NM, desc: clip(intro), type: 'website', status: 404, body: '<p>الكتاب غير متاح</p>', ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: NM } });
    const title = pair(b.t), au = pair(b.au), desc = clip(`${au ? au + ' — ' : ''}${pair(b.d) || title}`);
    const cur = (LB.cfg && LB.cfg.cur) || 'USD';
    return render(env, request, { path: '/library/book/' + slug(b), title, desc, img: b.cover || '', type: 'book', body: `<article><h1>${esc(title)}</h1>${au ? `<p>${esc(au)}</p>` : ''}<p>${esc(pair(b.d))}</p></article>`, ld: { '@context': 'https://schema.org', '@type': 'Book', name: title, author: au ? { '@type': 'Person', name: au } : undefined, description: desc, isbn: b.isbn || undefined, numberOfPages: +b.pages || undefined, datePublished: b.year ? String(b.year) : undefined, image: b.cover || undefined, url: SITE + '/library/book/' + slug(b), publisher: ORG, isAccessibleForFree: !!b.free, offers: { '@type': 'Offer', price: b.free ? 0 : +b.price || 0, priceCurrency: cur, availability: 'https://schema.org/InStock', url: SITE + '/library/book/' + slug(b) } } });
  }
  return env.ASSETS.fetch(request);
}

export async function works(ctx, rest) {
  const { env, request } = ctx;
  const C = await content(env, request, ['WORKS']), W = C.WORKS || {};
  const cats = Array.isArray(W.cats) && W.cats.length ? W.cats : WKCATS;
  const items = (Array.isArray(W.items) ? W.items : []).filter((x) => x && x.id && x.st !== 'draft');
  const slug = (x) => x.slug || x.id, NM = 'الأعمال المنجزة والإنجازات';
  const intro = 'ما أنجزه مركز الربى للتدريب وبناء القدرات من كورسات ومواقع إلكترونية وشراكات ودراسات وأبحاث منشورة وجوائز.';
  if (!rest.length) return render(env, request, { path: '/works', title: NM, desc: clip(intro), img: W.bg || '', type: 'website', body: `<article><h1>${NM}</h1><p>${esc(intro)}</p>${cats.map((c) => `<a href="/works/${esc(c.id)}">${esc(pair(c.n))}</a>`).join(' ')}${list(items.map((x) => pair(x.t)))}</article>`, ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: NM, url: SITE + '/works', provider: ORG } });
  if (rest.length === 1 && ok(rest[0])) {
    const c = cats.find((x) => x.id === rest[0]);
    if (!c) return render(env, request, { path: '/works', title: NM, desc: clip(intro), type: 'website', status: 404, body: '<p>الصفحة غير موجودة</p>', ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: NM } });
    const L = items.filter((x) => x.cat === c.id), title = pair(c.n);
    return render(env, request, { path: '/works/' + c.id, title: `${title} | ${NM}`, desc: clip(`${title}: ${L.slice(0, 6).map((x) => pair(x.t)).join('، ') || intro}`), type: 'website', body: `<article><h1>${esc(title)}</h1>${L.map((x) => `<a href="/works/item/${esc(slug(x))}">${esc(pair(x.t))}</a>`).join(' ')}</article>`, ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: SITE + '/works/' + c.id, breadcrumb: crumbs([['الرئيسية', '/'], [NM, '/works'], [title, '/works/' + c.id]]) } });
  }
  if (rest.length === 2 && rest[0] === 'item' && ok(rest[1])) {
    const x = items.find((y) => slug(y) === rest[1] || y.id === rest[1]);
    if (!x) return render(env, request, { path: '/works', title: NM, desc: clip(intro), type: 'website', status: 404, body: '<p>العنصر غير متاح</p>', ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: NM } });
    const title = pair(x.t), desc = clip(pair(x.sum) || pair(x.d) || title);
    return render(env, request, { path: '/works/item/' + slug(x), title, desc, img: x.img || '', body: `<article><h1>${esc(title)}</h1>${String(pair(x.d)).split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('')}</article>`, ld: { '@context': 'https://schema.org', '@type': 'CreativeWork', name: title, description: desc, image: x.img || undefined, dateCreated: x.date || undefined, url: SITE + '/works/item/' + slug(x), creator: ORG } });
  }
  return env.ASSETS.fetch(request);
}

export async function contest(ctx) {
  const { env, request } = ctx;
  const desc = 'مسابقة شهرية من مركز الربى للتدريب وبناء القدرات: أسئلة تُصحَّح آلياً، وشروط واضحة، وجوائز، وأرشيف للنتائج والفائزين.';
  return render(env, request, { path: '/contest', title: 'المسابقة الشهرية', desc, type: 'website', body: `<article><h1>المسابقة الشهرية</h1><p>${esc(desc)}</p></article>`, ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'المسابقة الشهرية', url: SITE + '/contest', publisher: ORG } });
}
