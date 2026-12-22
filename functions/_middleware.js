// روابط أقسام الموقع النظيفة (/programs و/trainers/safety و/about/gm-word ...): تُفتح مباشرة بعنوان ووصف مناسبين
// للمشاركة ومحركات البحث، ثم يتولى الموقع عرض القسم نفسه. كل ما عداها يمر كما هو دون أي تغيير.
import { render, ORG, SITE } from './_seo.js';

const CAT = { mining: ['برامج التعدين والاستكشاف', 'Mining & Exploration'], processing: ['برامج معالجة المعادن', 'Mineral Processing'], safety: ['برامج السلامة والصحة المهنية', 'Safety & Health'], management: ['برامج الإدارة وتقنية المعلومات', 'Management & IT'], 'design-labs': ['برامج التصميم والمختبرات', 'Design & Labs'], research: ['برامج البحث العلمي', 'Research Programs'] };
const DEP = { mining: 'مدربو المناجم والاستكشاف', processing: 'مدربو المعالجة والاستخلاص', safety: 'مدربو السلامة والصحة المهنية', management: 'مدربو الإدارة والحاسوب والبيانات', 'design-labs': 'مدربو التصميم الهندسي' };
const PAGES = {
  '/programs': ['البرامج التدريبية', 'برامج تدريبية متخصصة في التعدين ومعالجة المعادن والسلامة والإدارة والبحث العلمي، حضورياً وعن بُعد.'],
  '/trainers': ['المدربون', 'نخبة من الأكاديميين والمهندسين والخبراء في التعدين ومعالجة المعادن والسلامة والإدارة.'],
  '/calendar': ['الدورات القادمة', 'مواعيد الدورات التدريبية القادمة في مركز الربى، مع الحجز وإضافة الموعد للتقويم.'],
  '/contact': ['تواصل معنا', 'تواصل مع مركز الربى للتدريب وبناء القدرات عبر الهاتف وواتساب والبريد.'],
  '/services': ['للمؤسسات والشركات', 'خدمات متقدمة وبرامج مصممة لفرق العمل، مع عروض أسعار للتدريب المؤسسي.'],
  '/opportunities': ['المنح والتدريب الميداني', 'المنح الدراسية، والدراسة في الخارج، والتدريب الميداني، واستشارات مهنية لمسارك.'],
  '/opportunities/career-advisor': ['مستشارك المهني', 'جلسات استشارية مهنية مع متخصصين، أو انضم إلينا مستشاراً في مجالك.'],
  '/about': ['من نحن', 'مركز الربى للتدريب وبناء القدرات: لماذا نحن، وكلمة المدير العام، وما أنجزناه.'],
  '/about/why-us': ['لماذا الربى؟', 'ما يميز مركز الربى للتدريب وبناء القدرات.'],
  '/about/gm-word': ['كلمة المدير العام', 'كلمة المدير العام والمؤسس لمركز الربى للتدريب وبناء القدرات.'],
  '/about/delivered': ['البرامج المنفذة', 'برامج تدريبية نفذها مركز الربى للمؤسسات والأفراد.'],
  '/about/success-stories': ['قصص النجاح', 'قصص نجاح متدربي مركز الربى.'],
  '/about/reviews': ['آراء المتدربين', 'آراء وتقييمات متدربي مركز الربى.'],
  '/partners': ['شركاء النجاح', 'جهات عملت مع المركز في التدريب والتدريب الميداني.'],
  '/register': ['سجّل الآن', 'سجّل في برنامج تدريبي بنفسك، أو اطلب عرضاً لتدريب فريق جهتك.'],
  '/verify': ['التحقق من الشهادات', 'تأكد من صحة أي شهادة صادرة من مركز الربى برقمها أو برمز QR.'],
  '/courses': ['الكورسات المسجلة', 'دروس مسجلة لمدربي المركز مع اختبارات وشهادة إتمام.'],
  '/blog': ['المدونة العلمية', 'مقالات تطبيقية في التعدين ومعالجة المعادن والسلامة والإدارة والبحث العلمي.'],
  '/feedback': ['مقترحات وملاحظات', 'شاركنا مقترحاتك وملاحظاتك حول برامج المركز وخدماته.'],
  '/privacy': ['سياسة الخصوصية', 'سياسة الخصوصية لموقع مركز الربى للتدريب وبناء القدرات.'],
  '/terms': ['شروط الاستخدام', 'شروط استخدام موقع مركز الربى للتدريب وبناء القدرات.'],
};
export const TRAINER_DOCS = /^\/assets\/docs\/trainer-(agreement|financial-policy)\.pdf$/i;
const PRIVATE = /^\/(account|certificate|course)(\/|$)/;

function meta(p) {
  let m;
  if (PAGES[p]) return PAGES[p];
  if ((m = p.match(/^\/programs\/([a-z0-9-]+)$/)) && CAT[m[1]]) return [CAT[m[1]][0], `${CAT[m[1]][0]} في مركز الربى للتدريب وبناء القدرات: المحاور والمواعيد والتسجيل.`];
  if ((m = p.match(/^\/trainers\/([a-z0-9-]+)$/)) && DEP[m[1]]) return [DEP[m[1]], `${DEP[m[1]]} في مركز الربى للتدريب وبناء القدرات.`];
  if ((m = p.match(/^\/blog\/category\/([a-z0-9-]+)$/))) return ['المدونة العلمية', 'مقالات المدونة العلمية لمركز الربى حسب التصنيف.'];
  if ((m = p.match(/^\/about\/delivered\/([a-z0-9-]+)$/))) return ['البرامج المنفذة', 'برنامج نفذه مركز الربى للتدريب وبناء القدرات.'];
  if (PRIVATE.test(p)) return ['مركز الربى للتدريب وبناء القدرات', 'مركز الربى للتدريب وبناء القدرات.', true];
  return null;
}

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const u = new URL(request.url), p = u.pathname.replace(/\/+$/, '') || '/';
  // اتفاقية المدربين وسياستهم المالية: للقراءة داخل بوابة المدرب فقط، لا تُفتح ولا تُنزَّل برابط مباشر
  if (TRAINER_DOCS.test(p)) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (request.method !== 'GET') return ctx.next();
  if (p === '/' || p.startsWith('/api/') || p.startsWith('/admin') || /\.[a-z0-9]{2,5}$/i.test(p)) return ctx.next();
  const mt = meta(p);
  if (!mt) return ctx.next();
  try {
    const res = await render(env, request, { path: p, title: mt[0], desc: mt[1], type: 'website', body: `<h1>${mt[0]}</h1><p>${mt[1]}</p>`, ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: mt[0], description: mt[1], url: SITE + p, publisher: ORG } });
    if (mt[2]) { const h = new Headers(res.headers); h.set('x-robots-tag', 'noindex'); h.set('cache-control', 'no-store'); return new Response(res.body, { status: res.status, headers: h }); }
    return res;
  } catch (e) { return ctx.next(); }
}
