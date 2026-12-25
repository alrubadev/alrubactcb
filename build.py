#!/usr/bin/env python3
"""مولّد موقع شركة الربى للتنمية المحدودة (عربي + إنجليزي).

الاستخدام:  python3 build.py
- النصوص كلها في content.py
- التنسيق في assets/site.css والسلوك في assets/site.js
- الصفحات العربية في المجلد الرئيسي، والإنجليزية في المجلد en/

بعد شراء النطاق ضع عنوانه في SITE_URL ثم أعد التشغيل؛ فتُضاف الروابط
القانونية (canonical) وروابط اللغات (hreflang) ويُنشأ sitemap.xml."""
import json, re
from html import escape as e
from pathlib import Path
from content import H, T, SERVICES, POSTS, SPECS, SOCIAL, TRAINING_SITE, PHONE, PHONE_RAW
import content_zh  # يضيف الصينية إلى كل النصوص
from privacy_content import PRIVACY, UPDATED as PRIVACY_UPDATED
import json as _json
try:   # نص السياسة من لوحة التحكم إن وُجد (content/privacy.json)
    _pv = _json.loads((Path(__file__).parent / 'content' / 'privacy.json').read_text(encoding='utf-8'))
    PRIVACY_UPDATED = str(_pv.get('updated') or (_pv.get('ar') or {}).get('updated') or PRIVACY_UPDATED)[:10]
    for _L in PRIVACY:
        _d = _pv.get(_L) or {}
        for _k in ('title', 'intro', 'meta'):
            if (_d.get(_k) or '').strip(): PRIVACY[_L][_k] = _d[_k].strip()
        _secs = [(x.get('title') or '', [ln.strip() for ln in (x.get('body') or '').split('\n') if ln.strip()]) for x in (_d.get('sections') or []) if (x or {}).get('title')]
        if _secs: PRIVACY[_L]['sections'] = _secs
except FileNotFoundError:
    pass
import cms  # المقالات والأخبار وصورة الواجهة من مجلد content/ (تحررها لوحة التحكم /admin)
POSTS = cms.load_posts()
NEWS_LATEST, NEWS = cms.load_news()
ACT_LATEST, ACTS = cms.load_activities()
SITE = cms.load_site()
def _theme_css():
    """ألوان نصوص الموقع من اللوحة: لكل دور لون، والفارغ يبقى على التصميم الأصلي"""
    vals = cms._load(cms.ROOT / 'theme.json', {}) or {}
    roles = json.loads((Path(__file__).parent / 'theme_roles.json').read_text(encoding='utf-8'))['roles']
    out = []
    for r in roles:
        v = (vals.get(r['key']) or '').strip()
        if r.get('css') and re.fullmatch(r'#[0-9a-fA-F]{3,8}', v):
            out.append(r['css'].replace('{c}', v))
    return ('<style id="rb-theme">' + ''.join(out) + '</style>') if out else ''
THEME_CSS = _theme_css()
SECS = cms._load(cms.ROOT / 'sections.json', {})   # إظهار/إخفاء الأقسام وصورها
# صور كل صفحة وإظهار أقسامها: تُحفظ داخل نافذة الصفحة نفسها في اللوحة (حقل 🖼)
SETUP_SRC = {'index': ('texts/general.json', 'page_setup'), 'about': ('texts/about.json', 'page_setup'),
    'services': ('texts/services.json', 'page_setup'), 'service': ('texts/services.json', 'service_setup'),
    'operations': ('texts/operations.json', 'page_setup'), 'training': ('texts/training.json', 'page_setup'),
    'sectors': ('texts/sectors.json', 'page_setup'), 'contact': ('texts/contact.json', 'page_setup'),
    'blog': ('texts/blog.json', 'page_setup'), 'join': ('texts/join.json', 'page_setup'),
    'track': ('texts/join.json', 'track_setup'), 'projects': ('texts/sections_text.json', 'projects_setup'),
    'consultants': ('texts/sections_text.json', 'consultants_setup'), 'privacy': ('privacy.json', 'page_setup')}
def setup(stem):
    src = SETUP_SRC.get(stem)
    if not src: return {}
    d = cms._load(cms.ROOT / src[0], {}) or {}
    return ((d.get('ar') or {}).get(src[1])) or {}
for _st in SETUP_SRC:   # الإعداد في نافذة الصفحة يتقدّم على الملف القديم sections.json
    _v = {k: v for k, v in setup(_st).items() if isinstance(v, dict)}
    if _v: SECS[_st] = {**(SECS.get(_st) or {}), **_v}
SEC_PAGES = {'index.html','about.html','services.html','projects.html','consultants.html','operations.html','training.html','sectors.html','blog.html','join.html','contact.html','privacy.html'} | {f'service-{x}.html' for x in ('ore-assessment','processing','metallurgical-lab','ehs','workforce')}
import hashlib as _hl
# رقم إصدار للتنسيق والسلوك: يتغير مع كل تعديل فيجبر المتصفح على تحميل النسخة الجديدة
ASSET_V = _hl.sha1(b''.join((Path(__file__).parent / 'assets' / f).read_bytes() for f in ('site.css', 'site.js'))).hexdigest()[:8]
# المرحلة الثانية من اللوحة: النصوص والخدمات والتخصصات والإعدادات العامة
BASE_SLUGS = [s['slug'] for s in SERVICES]          # ترتيب الخدمات الأصلي (تعتمد عليه السلسلة ومجالات التركيز)
# تسميات القائمة الجديدة (هيكل مؤسسي: الرئيسية، من نحن، خدماتنا، مجالات أعمالنا، المعرفة والأخبار، الوظائف، اتصل بنا)
H.update(projects_nav=('المشاريع والخبرات', 'Projects', '项目与经验'), bank_nav=('بنك الكوادر', 'Workforce Bank', '人才库'), home_nav=('الرئيسية', 'Home', '首页'), works_nav=('مجالات أعمالنا', 'Our work', '业务领域'),
         knowledge_nav=('المعرفة والأخبار', 'Insights & news', '资讯与知识'), careers_nav=('الوظائف', 'Careers', '招聘'),
         contact_nav=('اتصل بنا', 'Contact', '联系我们'))
# نصوص الأقسام الجديدة (صياغة لما في الموقع من محتوى، بلا معلومات جديدة)
X3 = {
 'ar': dict(exp_t='خبراتنا وقدراتنا الفنية', exp_e='Expertise', exp_l='فرق متخصصة في الجيولوجيا، وهندسة التعدين ومعالجة الخامات، والسلامة والصحة المهنية.',
            sus_t='الاستدامة والالتزام البيئي', sus_e='Sustainability', sus_iso='نسعى لمواءمة أعمالنا مع متطلبات:', sus_more='خدمات البيئة والسلامة',
            sec_more='مجالات أعمالنا', car_more='انضم إلى بنك الكوادر', svc_e='Services', sec_e='Sectors',
            works_t='ما ننفّذه', works_e='What we do', works_l='أعمالنا موزعة على مجالات مترابطة تغطي دورة المشروع التعديني كاملة.',
            news_t='آخر الأخبار', news_e='News', arts_t='المقالات الفنية', arts_e='Articles', meth_t='منهجية العمل', meth_e='How we work',
            meth_l='نعمل وفق مراحل واضحة تبدأ بالتقييم وتنتهي بنقل المعرفة إلى فريق العميل.', more='التفاصيل',
            goals_t='أهدافنا', goals_e='Our objectives', goals='تقديم حلول فنية متكاملة لقطاع التعدين، من تقييم الخام حتى الإنتاج المستقر.\nرفع كفاءة عمليات المعالجة وزيادة الاسترجاع وتقليل الفاقد والتكاليف.\nتوفير كوادر فنية مؤهلة للشركات وتطوير قدراتها باستمرار.\nالالتزام بمعايير الجودة والسلامة وحماية البيئة في كل أعمالنا.',
            cons_t='المستشارون', cons_qual='المؤهلات العلمية', cons_pos='المناصب والخبرات', cons_exp='مجالات الخبرة', cons_cert='الشهادات المهنية', cons_l='نخبة من المستشارين والخبراء الذين تستند إليهم الشركة في أعمالها الفنية والهندسية.', cons_empty='تُضاف السير المهنية للمستشارين هنا قريباً.', svc_explore='اكتشف المزيد', proj_t='المشاريع والخبرات', proj_e='Projects & experience', proj_l='نماذج من مشاريعنا وخبراتنا في مجالات عمل الشركة.',
            proj_all='كل المشاريع', proj_empty='نعمل على توثيق مشاريعنا وخبراتنا، وتُضاف هنا تباعاً.', all_cat='الكل', related='مشاريع مرتبطة بهذه الخدمة',
            sub_req='اطلب هذه الخدمة', subs_t='الخدمات الفرعية', subs_e='Services', tc_btn='موقع المركز', tc_more='صفحة المركز',
            bank_t='بنك الكوادر الفنية', bank_e='Technical Workforce Bank', bank_btn='سجّل في بنك الكوادر', bank_req='اطلب كوادر لشركتك', track_btn='تتبّع طلبك',
            works_meta='مجالات أعمال شركة الرُبى للتنمية: الاستكشاف والتعدين، معالجة الخامات، المعامل والبيانات، تشغيل المصانع، البيئة والسلامة، والتدريب، والقطاعات التي نخدمها.'),
 'en': dict(exp_t='Our expertise & technical capabilities', exp_e='الخبرات', exp_l='Specialist teams in geology, mining engineering and mineral processing, and occupational health and safety.',
            sus_t='Sustainability & environmental commitment', sus_e='الاستدامة', sus_iso='We work to align our work with the requirements of:', sus_more='Environment & safety services',
            sec_more='Our work', car_more='Join the talent pool', svc_e='خدماتنا', sec_e='القطاعات',
            works_t='What we do', works_e='ما ننفّذه', works_l='Our work spans connected fields that cover the full mining project cycle.',
            news_t='Latest news', news_e='الأخبار', arts_t='Technical articles', arts_e='المقالات', meth_t='How we work', meth_e='منهجية العمل',
            meth_l='We work in clear stages, from assessment to knowledge transfer to the client’s team.', more='Details',
            goals_t='Our objectives', goals_e='أهدافنا', goals='Deliver integrated technical solutions to the mining sector, from ore assessment to stable production.\nImprove the efficiency of processing operations, raise recovery and reduce losses and costs.\nProvide companies with qualified technical staff and continuously develop their capabilities.\nUphold quality, safety and environmental standards in all our work.',
            cons_t='Consultants', cons_qual='Academic qualifications', cons_pos='Positions & experience', cons_exp='Areas of expertise', cons_cert='Professional memberships', cons_l='The consultants and experts the company draws on in its technical and engineering work.', cons_empty='Our consultants’ professional profiles will be added here soon.', svc_explore='Discover more', proj_t='Projects & experience', proj_e='المشاريع والخبرات', proj_l='Examples of our projects and experience across the company’s fields of work.',
            proj_all='All projects', proj_empty='We are documenting our projects and experience; they will be added here progressively.', all_cat='All', related='Projects related to this service',
            sub_req='Request this service', subs_t='Sub-services', subs_e='الخدمات الفرعية', tc_btn='Center website', tc_more='Center page',
            bank_t='Technical Workforce Bank', bank_e='بنك الكوادر الفنية', bank_btn='Join the workforce bank', bank_req='Request staff for your company', track_btn='Track your application',
            works_meta='Al-Ruba Development’s fields of work: exploration and mining, mineral processing, laboratories and data, plant operations, environment and safety, training, and the sectors we serve.'),
 'zh': dict(exp_t='专业能力与技术实力', exp_e='Expertise', exp_l='在地质、采矿工程与矿物加工以及职业健康与安全领域的专业团队。',
            sus_t='可持续发展与环保承诺', sus_e='Sustainability', sus_iso='我们努力使工作符合以下标准要求：', sus_more='环境与安全服务',
            sec_more='业务领域', car_more='加入人才库', svc_e='Services', sec_e='Sectors',
            works_t='我们的业务', works_e='What we do', works_l='我们的业务分布于相互衔接的领域，覆盖矿业项目全周期。',
            news_t='最新动态', news_e='News', arts_t='技术文章', arts_e='Articles', meth_t='工作方法', meth_e='How we work',
            meth_l='我们按清晰的阶段开展工作，从评估开始，到向客户团队转移知识结束。', more='详情',
            goals_t='我们的目标', goals_e='Our objectives', goals='为矿业提供从矿石评价到稳定生产的一体化技术解决方案。\n提高选矿作业效率，提升回收率，降低损失与成本。\n为企业提供合格技术人员，并持续提升其能力。\n在所有工作中坚持质量、安全与环保标准。',
            cons_t='顾问团队', cons_qual='学历', cons_pos='职务与经历', cons_exp='专业领域', cons_cert='专业资格', cons_l='公司在技术与工程工作中所依托的顾问与专家。', cons_empty='顾问的专业简介即将在此发布。', svc_explore='了解更多', proj_t='项目与经验', proj_e='Projects & experience', proj_l='我们在公司各业务领域的项目与经验示例。',
            proj_all='全部项目', proj_empty='我们正在整理项目与经验，将陆续在此发布。', all_cat='全部', related='与本服务相关的项目',
            sub_req='申请此服务', subs_t='子服务', subs_e='Services', tc_btn='中心网站', tc_more='中心页面',
            bank_t='技术人才库', bank_e='Technical Workforce Bank', bank_btn='加入人才库', bank_req='为企业申请人员', track_btn='查询申请',
            works_meta='Al-Ruba 发展有限公司的业务领域：勘探与采矿、选矿、实验室与数据、工厂运营、环境与安全、培训及服务行业。'),
}
# بطاقات «خبراتنا وقدراتنا الفنية» (مستقلة عن تخصصات بنك الكوادر)
EXP_ITEMS = {'ar': [('الجيولوجيا', 'جيولوجيون ومهندسو حفر وتفجير، وكيميائيون وفنيو مختبرات وتحاليل.'), ('هندسة التعدين ومعالجة الخامات', 'مهندسو تعدين ومعالجة واستخلاص ومهندسون كيميائيون، وفنيو التعدين والمعالجة وتشغيل المصانع.'), ('السلامة والصحة المهنية', 'مهندسو وأخصائيو السلامة والصحة المهنية، ومهندسو وأخصائيو البيئة والجودة.')], 'en': [('Geology', 'Geologists and drilling & blasting engineers, plus chemists and laboratory and assay technicians.'), ('Mining engineering & mineral processing', 'Mining, processing, metallurgical and chemical engineers, plus mining, processing and plant operations technicians.'), ('Occupational health & safety', 'Health & safety engineers and specialists, plus environmental and quality engineers and specialists.')], 'zh': [('地质', '地质师与钻爆工程师，以及化学师和实验室与化验技术员。'), ('采矿工程与矿物加工', '采矿、选矿、冶金及化学工程师，以及采矿、选矿与工厂运营技术员。'), ('职业健康与安全', '健康与安全工程师及专员，以及环境与质量工程师及专员。')]}
for _L in X3:
    X3[_L]['exp_items'] = EXP_ITEMS[_L]
    for _k, _v in X3[_L].items(): T[_L].setdefault(_k, _v)
cms.apply_texts(H, T)
for _k in cms.HIDDEN:            # النصوص المخفية من اللوحة تُفرَّغ، وعناصرها الفارغة تُزال من الصفحات
    for _L in cms.LANGS: T[_L][_k] = ''
X3 = {_L: T[_L] for _L in X3}   # النصوص الجديدة قابلة للتعديل من اللوحة (content/texts/sections_text.json)
SERVICES[:] = cms.load_services(SERVICES)
SPECS[:] = cms.load_specs(SPECS)
# دمج الخدمات المتقاربة (ديسمبر 2026): الصفحات القديمة تُحوَّل إلى الصفحة المدموجة (انظر _redirects)
MERGED = {'service-exploration.html': 'service-ore-assessment.html', 'service-mining.html': 'service-ore-assessment.html',
          'service-exploration-mining.html': 'service-ore-assessment.html',
          'service-chemical-lab.html': 'service-metallurgical-lab.html', 'service-data.html': 'service-metallurgical-lab.html',
          'service-labs-data.html': 'service-metallurgical-lab.html'}
# الخدمة المدموجة تبقى مخفية إلا إذا كان لها ملف في content/services وفيه «إخفاء الخدمة» مطفأ (تُظهر من اللوحة)
def _svc_on(sl):
    f = cms.ROOT / 'services' / (sl[:-5] + '.json')
    if not f.exists(): return False
    d = cms._load(f, {}) or {}
    return (d.get('ar') or d).get('hidden') is False
UNMERGED = {k for k in MERGED if _svc_on(k)}
for _k in UNMERGED: MERGED.pop(_k)
SERVICES[:] = [s for s in SERVICES if s['slug'] not in MERGED]
PROJECTS = cms.load_projects()
CONSULTANTS = cms.load_consultants()   # تُتجاهل ملفاتها حتى لو بقيت في المستودع
SERVICES.sort(key=lambda s: s.get('order', 99))
SVC = {s['slug']: s for s in SERVICES}
VIS = [s for s in SERVICES if not s.get('hidden')]
def svc_at(k):
    sl = MERGED.get(BASE_SLUGS[k], BASE_SLUGS[k])
    return SVC.get(sl) or (VIS[0] if VIS else SERVICES[0])
def slink(s): return 'services.html' if s.get('hidden') else s['slug']
# الخدمات داخل الصفحات والتذييل (مركز التدريب يبقى في القائمة المنسدلة أعلى الموقع فقط)
VIS_BODY = [s for s in VIS if slink(s) != 'training.html']
PHONE = (SITE.get('phone') or PHONE).strip()
PHONE_RAW = re.sub(r'\D', '', SITE.get('whatsapp') or '') or PHONE_RAW
TRAINING_SITE = (SITE.get('training_site') or TRAINING_SITE).strip()
SOC_NAMES = {k: tuple(n) for k, u, *n in SOCIAL}
SOC_NAMES.update({k: v for k, v in {'x': ('إكس', 'X', 'X'), 'youtube': ('يوتيوب', 'YouTube', 'YouTube'), 'web': ('الموقع', 'Website', '网站'),
                  'rg': ('ResearchGate', 'ResearchGate', 'ResearchGate'), 'facebook': ('فيسبوك', 'Facebook', 'Facebook'),
                  'linkedin': ('لينكدإن', 'LinkedIn', 'LinkedIn')}.items() if k not in SOC_NAMES})
if any((x or {}).get('url') for x in SITE.get('social') or []):   # قائمة فارغة ← تبقى الحسابات الحالية
    SOCIAL = [(x.get('icon') or 'web', x['url'].strip(), *SOC_NAMES.get(x.get('icon') or 'web', ('', '', ''))) for x in SITE['social'] if (x or {}).get('url')]

SITE_URL = 'https://www.alrubadev.com'   # مثال: 'https://www.example.com' — بدون شرطة في النهاية
OUT = Path(__file__).parent
LANGS = ('ar', 'en', 'zh')
IX = {'ar': 0, 'en': 1, 'zh': 2}
ALT = {'ar': 1, 'en': 0, 'zh': 1}   # لغة السطر الصغير تحت العناوين
LNAME = {'ar': 'العربية', 'en': 'English', 'zh': '中文'}
LSHORT = {'ar': 'ع', 'en': 'EN', 'zh': '中文'}
DIRN = {'ar': '', 'en': 'en/', 'zh': 'zh/'}

ICONS = {
 'search':'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M8.5 11h5M11 8.5v5"/>',
 'mine':'<path d="M2 20l7-12 4 6 3-4 6 10z"/><path d="M9 8l2 3"/>',
 'plant':'<path d="M3 21V11l5 3V11l5 3V7h4v14z"/><path d="M17 7V3h3v18"/><path d="M3 21h18"/>',
 'gear':'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
 'flask':'<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
 'micro':'<path d="M6 21h12M9 17h6M12 17v-3M10 4l4 0M11 4v7a3 3 0 0 0 3 3h0a4 4 0 0 0 4-4"/><path d="M9 21a6 6 0 0 1 3-4"/>',
 'helmet':'<path d="M3 17h18v2H3z"/><path d="M5 17a7 7 0 0 1 14 0"/><path d="M10 10V7h4v3"/>',
 'train':'<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20l4-4 4 4M7 12l3-3 2 2 4-4"/>',
 'people':'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0M14 20a5 5 0 0 1 7-4.5"/>',
 'leaf':'<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l8-8"/>',
 'phone':'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
 'chat':'<path d="M4 20l1.5-4A8 8 0 1 1 9 19.2z"/><path d="M9 10h6M9 13h4"/>',
 'pin':'<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
 'chart':'<path d="M3 21h18"/><path d="M6 17v-5M11 17V7M16 17v-8M21 17V4"/>',
 'pen':'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
 'upload':'<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
 'eye':'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 'facebook':'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M15.5 8H14a2 2 0 0 0-2 2v11M9.5 13h5"/>',
 'x':'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 7.5l8 9M16 7.5l-8 9"/>',
 'web':'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
 'rg':'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 17V8h3a2.3 2.3 0 0 1 0 4.6H8M11 12.6l3 4.4M17 9.5a1.5 1.5 0 0 0-3 0v3a1.5 1.5 0 0 0 3 0v-1h-1.2"/>',
 'youtube':'<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10.5 9.5v5l4-2.5z"/>',
 'linkedin':'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 10.5V17M8 7.5v.01M12 17v-6.5M12 13.5c0-1.7 1-3 2.5-3s2 1 2 2.6V17"/>',
 'shield':'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-4.5"/>',
}
def icon(n):
    if n not in ICONS and ('/' in n or '.' in n):   # أيقونة مرفوعة من اللوحة
        return f'<img class="icimg" src="{e("/" + n.lstrip("/") if not n.startswith("http") else n)}" alt="" aria-hidden="true" loading="lazy">'
    return f'<svg viewBox="0 0 24 24" aria-hidden="true">{ICONS.get(n, ICONS["mine"])}</svg>'

STRATA = '''<svg class="strata" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
<path d="M0 6 H1440 V30 C1200 24 1000 38 760 30 C520 22 300 38 0 28Z" fill="#5b4a2b"/>
<path d="M0 28 C300 38 520 22 760 30 C1000 38 1200 24 1440 30 V56 C1180 48 980 62 720 54 C460 46 260 62 0 52Z" fill="#46392a"/>
<path d="M0 52 C260 62 460 46 720 54 C980 62 1180 48 1440 56 V80 H0Z" fill="#2f281f"/>
<path d="M0 0 H1440 V6 H0Z" fill="#6e7232"/>
<path d="M180 40 C300 32 380 50 520 40 C600 34 660 46 720 38" fill="none" stroke="#e9b949" stroke-width="4" stroke-linecap="round"/>
<path d="M900 64 C980 56 1060 70 1160 60 C1220 55 1270 62 1320 58" fill="none" stroke="#e9b949" stroke-width="3.5" stroke-linecap="round"/>
</svg>'''

SCENE = '''<svg viewBox="0 0 1440 760" preserveAspectRatio="xMidYMax slice">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c2119"/><stop offset="1" stop-color="#244a37"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f2a541" stop-opacity=".55"/><stop offset="1" stop-color="#f2a541" stop-opacity="0"/></radialGradient>
<linearGradient id="m1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#163a2c"/><stop offset="1" stop-color="#3c5a2f"/></linearGradient>
<linearGradient id="m2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b5f2f"/><stop offset="1" stop-color="#a8913a"/></linearGradient>
<linearGradient id="far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d5340"/><stop offset="1" stop-color="#25473a"/></linearGradient>
<linearGradient id="vein" x1="0" x2="1"><stop offset="0" stop-color="#f2c75c"/><stop offset="1" stop-color="#c99a2e"/></linearGradient>
</defs>
<rect width="1440" height="760" fill="url(#sky)"/>
<circle cx="330" cy="250" r="230" fill="url(#glow)"/>
<circle cx="330" cy="250" r="104" fill="#f2a541"/>
<path d="M0 470 L120 380 L230 430 L380 330 L520 420 L640 360 L780 440 L900 390 L1060 450 L1200 400 L1440 460 V560 H0Z" fill="url(#far)" opacity=".8"/>
<path d="M40 560 L300 250 L380 330 L470 230 L640 470 L560 560Z" fill="url(#m1)"/>
<path d="M300 250 L380 330 L340 380 Z" fill="#0d2a1f" opacity=".55"/>
<path d="M470 230 L640 470 L560 560 L520 560 Z" fill="#0d2a1f" opacity=".35"/>
<path d="M430 560 L700 150 L1080 560Z" fill="url(#m2)"/>
<path d="M700 150 L1080 560 L880 560 Z" fill="#2a3b1f" opacity=".35"/>
<path d="M700 150 L640 240 L690 225 L715 260 L740 205Z" fill="#e8dcae" opacity=".55"/>
<path d="M0 556 H1440 V566 H0Z" fill="#6e7232"/>
<path d="M0 566 H1440 V620 C1200 612 1000 630 760 618 C520 606 300 628 0 614Z" fill="#5b4a2b"/>
<path d="M0 614 C300 628 520 606 760 618 C1000 630 1200 612 1440 620 V680 C1180 668 980 690 720 676 C460 664 260 690 0 674Z" fill="#46392a"/>
<path d="M0 674 C260 690 460 664 720 676 C980 690 1180 668 1440 680 V760 H0Z" fill="#2f281f"/>
<path d="M150 640 C260 628 340 660 470 640 C560 628 620 650 720 640" fill="none" stroke="url(#vein)" stroke-width="7" stroke-linecap="round"/>
<path d="M820 700 C900 684 980 712 1080 694 C1150 682 1210 700 1300 690" fill="none" stroke="url(#vein)" stroke-width="6" stroke-linecap="round"/>
<path d="M520 600 C560 596 600 606 640 598" fill="none" stroke="url(#vein)" stroke-width="4" stroke-linecap="round" opacity=".8"/>
<g id="pebbles"></g>
<g transform="translate(690 556)">
<path d="M-20 0 L0 -120 L20 0" fill="none" stroke="#dfe5d6" stroke-width="5"/>
<path d="M-12 -40 H12 M-7 -80 H7" stroke="#dfe5d6" stroke-width="4"/>
<rect x="-6" y="-128" width="12" height="10" fill="#f2a541"/>
<path d="M0 0 V82" stroke="#f2a541" stroke-width="4" stroke-dasharray="10 8"/>
<circle cx="0" cy="84" r="9" fill="#f2c75c"/>
</g>
<g transform="translate(460 556)" fill="#183a2d" stroke="#dfe5d6" stroke-width="3">
<rect x="0" y="-70" width="70" height="70"/>
<rect x="80" y="-50" width="44" height="50" rx="22"/>
<rect x="132" y="-50" width="44" height="50" rx="22"/>
<path d="M70 -60 L96 -110 L160 -110" fill="none"/>
<rect x="14" y="-120" width="14" height="50"/>
<path d="M18 -56 h14 v14 h-14z M44 -56 h14 v14 h-14z" fill="#f2a541" stroke="none"/>
</g>
</svg>'''

PAGES = ['index.html','about.html','services.html','operations.html','training.html','sectors.html','contact.html','blog.html','join.html','track.html','privacy.html'] + (['projects.html'] if PROJECTS else []) + (['consultants.html'] if CONSULTANTS else []) + [p['slug'] for p in POSTS] + [s['slug'] for s in VIS if s['slug'] not in cms.SPECIAL_SVC]
NAV = [('index.html','home_nav'),('about.html','about'),('services.html','services_nav'),('projects.html','projects_nav'),('training.html','training_nav'),('join.html','bank_nav'),('contact.html','contact_nav')]
if not PROJECTS:   # صفحة المشاريع تظهر في القائمة بعد إضافة أول مشروع من لوحة التحكم
    NAV.remove(('projects.html','projects_nav'))

def url(lang, file):
    """العنوان النهائي للصفحة كما يخدمه Cloudflare (بدون .html) — يُستعمل في canonical وhreflang وخريطة الموقع"""
    path = DIRN[lang] + ('' if file == 'index.html' else file[:-5])
    return f'{SITE_URL}/{path}'

# عنوان الصفحة الرئيسية في نتائج البحث: الاسم + أهم ما تقدمه الشركة
SEO_HOME = {'ar': 'خدمات التعدين ومعالجة الخامات والمعامل في السودان',
            'en': 'Mining, Ore Processing & Laboratory Services in Sudan',
            'zh': '苏丹采矿、选矿与实验室服务'}
LOCALE = {'ar': 'ar_AR', 'en': 'en_US', 'zh': 'zh_CN'}
ORG_ID = SITE_URL + '/#organization'
BUILD_DATE = __import__('datetime').date.today().isoformat()

def org_node():
    return {"@type": "Organization", "@id": ORG_ID, "name": T['en']['company'],
            "alternateName": [T['ar']['company'], T['zh']['company']], "url": SITE_URL + '/',
            "logo": {"@type": "ImageObject", "url": SITE_URL + '/assets/logo.png'}, "image": SITE_URL + '/assets/og-image.jpg',
            "description": T['en']['meta']['home'] if isinstance(T['en'].get('meta'), dict) and T['en']['meta'].get('home') else T['en']['tagline'],
            "telephone": PHONE, "areaServed": {"@type": "Country", "name": "Sudan"},
            "address": {"@type": "PostalAddress", "addressLocality": "Atbara", "addressRegion": "River Nile State", "addressCountry": "SD"},
            "contactPoint": [{"@type": "ContactPoint", "telephone": PHONE, "contactType": "customer service",
                              "availableLanguage": ["Arabic", "English", "Chinese"]}],
            "knowsAbout": [x['name'][1] for x in VIS],
            "sameAs": [u for _, u, *_ in SOCIAL] + [TRAINING_SITE]}

def ld_graph(lang, file, title, desc, crumb, h1, extra=None):
    """البيانات المنظمة (schema.org) لكل صفحة: الشركة، الموقع، مسار التنقل، ونوع الصفحة"""
    i = IX[lang]; g = [org_node()]
    if file == 'index.html':
        g.append({"@type": "WebSite", "@id": SITE_URL + '/#website', "url": url(lang, file), "name": T[lang]['company'],
                  "alternateName": T[lang]['short'], "inLanguage": lang, "publisher": {"@id": ORG_ID}})
    else:
        items = [(url(lang, 'index.html'), H['home'][i])] + [(url(lang, h), x) for h, x in (crumb or [])] + [(url(lang, file), h1 or title)]
        g.append({"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": n + 1, "name": nm, "item": u} for n, (u, nm) in enumerate(items)]})
    g.append({"@type": "WebPage", "@id": url(lang, file) + '#webpage', "url": url(lang, file), "name": title, "description": desc,
              "inLanguage": lang, "isPartOf": {"@id": SITE_URL + '/#website'}, "about": {"@id": ORG_ID}})
    g += extra or []
    return '<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", "@graph": g}, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'

def clean_links(html):
    """على Cloudflare: الروابط الداخلية بدون .html حتى لا يمر الزائر وGoogle بتحويلة في كل نقرة"""
    def f(m):
        pre, name, frag = m.group(1), m.group(2), m.group(3) or ''
        if name == 'index':
            return f'href="{pre or "./"}{frag}"'
        return f'href="{pre}{name}{frag}"'
    return re.sub(r'href="((?:\.\./)?(?:/)?(?:en/|zh/)?)([a-z0-9][a-z0-9-]*)\.html(#[^"]*|\?[^"]*)?"', f, html)
CLEAN = bool(__import__('os').environ.get('CF_PAGES'))

def hd(key, lang):
    """عنوان بلغة الصفحة وسطر تحته باللغة الأخرى"""
    i = IX[lang]
    return H[key][i], H[key][ALT[lang]]

def bdi(x): return f'<bdi dir="ltr">{e(x)}</bdi>'

def page(lang, file, title, desc, body, *, h1=None, alt=None, intro=None, crumb=None, mark='mine', active=None, hero=None, mark_img=None, mark_alt='', og=None, ld_extra=None, noindex=False):
    t = T[lang]; i = IX[lang]
    up = '' if lang == 'ar' else '../'                      # مسار الأصول
    to = lambda L: up + DIRN[L] + file                       # الصفحة نفسها بلغة أخرى
    switch = '<div class="langs" role="navigation" aria-label="Language">' + ''.join(
        f'<a href="{to(L)}" hreflang="{L}" lang="{L}" title="{LNAME[L]}"{" aria-current=\"true\"" if L == lang else ""}>{LSHORT[L]}</a>' for L in LANGS) + '</div>'
    flangs = ''.join(f'<a href="{to(L)}" hreflang="{L}" lang="{L}">{LNAME[L]}</a>' for L in LANGS if L != lang)
    arrow = '←' if lang == 'ar' else '→'
    chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
    MORE, LESS = {'ar': ('المزيد', 'أقل'), 'en': ('More', 'Less'), 'zh': ('更多', '收起')}[lang]
    def fmore(items):
        if not items: return ''
        links = ''.join(f'<a href="{slink(x)}">{e(x["name"][i])}</a>' if isinstance(x, dict) else x for x in items)
        return f'<details class="fx"><summary><span class="m">{MORE}</span><span class="l">{LESS}</span>{chev}</summary><div class="fxl">{links}</div></details>'
    _ql = [f'<a href="{h}">{H[k][i]}</a>' for h, k in NAV] + [f'<a href="consultants.html">{X3[lang]["cons_t"]}</a>', f'<a href="track.html">{H["track"][i]}</a>', f'<a href="{TRAINING_SITE}" target="_blank" rel="noopener">{t["training_site_link"]} ↗</a>']
    QL_HTML = ''.join(_ql[:4]) + fmore(_ql[4:])
    QLINKS = {'ar': 'روابط سريعة', 'en': 'Quick links', 'zh': '快速链接'}[lang]
    def nav_item(h, k):
        cur = ' aria-current="page"' if h == active else ''
        if h != 'services.html':
            return f'<a href="{h}"{cur}>{H[k][i]}</a>'
        sub = ''.join(f'<a href="{slink(x)}">{icon(x["icon"])}<span>{e(x["name"][i])}</span></a>' for x in VIS)
        SUB = {'ar': 'عرض الخدمات', 'en': 'Show services', 'zh': '显示服务'}[lang]
        return (f'<div class="dd"><a href="{h}"{cur}>{H[k][i]}{chev}</a><button class="ddt" type="button" aria-expanded="false" aria-label="{SUB}">{chev}</button>'
                f'<div class="ddm" role="group" aria-label="{H[k][i]}">{sub}</div></div>')
    nav = ''.join(nav_item(h, k) for h, k in NAV)
    if CONSULTANTS:   # زر «المستشارون» المتوهج في القائمة العلوية
        _cur = ' aria-current="page"' if file == 'consultants.html' else ''
        nav += f'<a class="glow navglow" href="consultants.html"{_cur}>{X3[lang]["cons_t"]}</a>'
    fnav = ''.join(f'<a href="{h}">{H[k][i]}</a>' for h, k in NAV)
    hero_inner = hero is None; fback = ''
    if hero is None:
        crumbs = f'<a href="index.html">{H["home"][i]}</a>' + ''.join(f' / <a href="{h}">{e(x)}</a>' for h, x in (crumb or [])) + f' / <span aria-current="page">{e(h1)}</span>'
        parent = (crumb or [('index.html', '')])[-1][0]
        BACK = {'ar': 'رجوع', 'en': 'Back', 'zh': '返回'}[lang]
        barrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' if lang == 'ar' else '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>'
        back = f'<a class="back" href="{parent}" data-back>{barrow}<span>{BACK}</span></a>'
        fback = f'<a class="fback" href="{parent}" data-back aria-label="{BACK}">{barrow}</a>'
        su = setup(file[:-5]) if not file.startswith('service-') else {}
        mark_img = mark_img or su.get('mark_img') or (SITE.get('page_images') or {}).get(file[:-5]) or ''
        mark_off = su.get('mark_show') is False
        mark_html = (f'<div class="mark photo"><img src="{cms.asset(mark_img, up)}" alt="{e(mark_alt)}" loading="lazy"></div>' if mark_img
                     else f'<div class="mark" aria-hidden="true">{icon(mark)}</div>')
        # خلفية اختيارية لمستطيل العنوان من اللوحة (الإعدادات العامة ← خلفيات عناوين الصفحات)، وللخدمة صورتها
        if file.startswith('service-'):
            _sv = SVC.get(file) or {}
            pbg = (_sv.get('head_img') or _sv.get('image') or '') if _sv.get('head_show', True) else ''
        else:
            pbg = (su.get('head_img') or (SITE.get('page_bg') or {}).get(file[:-5].replace('-', '_')) or '') if su.get('head_show') is not False else ''
        # صورة الخلفية عنصر <img> حقيقي داخل المستطيل (أثبت من خلفيات CSS ولا تتأثر بمسار ملف التنسيق)
        pimg = (f'<img class="pbg" src="{cms.asset(pbg, up)}" alt="" aria-hidden="true" decoding="async">' if pbg else '')
        pstyle = ''
        hero = f'''<section class="phero"><div class="wrap"><div class="pbox{' has-bg' if pbg else ''}"{pstyle}>{pimg}<div class="pbt">
<div class="ptop"><nav class="crumbs" aria-label="{t['crumbs']}">{crumbs}</nav>{back}</div>
<h1>{e(h1)}</h1>{f'<p class="alt">{e(alt)}</p>' if alt else ''}{f'<p class="intro">{e(intro)}</p>' if intro else ''}
</div>{'' if (pbg or mark_off) else mark_html}</div></div></section>'''
    cta_band = '' if file == 'index.html' else (f'<section class="band cta-band deep"><div class="wrap"><div><h2>{t["cta_title"]}</h2><p>{t["cta_text"]}</p></div>'
        f'<div class="acts"><a class="btn pri" href="contact.html">{t["request"]}</a><a class="btn sec" href="https://wa.me/{PHONE_RAW}">{t["wa_label"]}: <bdi dir="ltr">{PHONE}</bdi></a></div></div></section>')
    full_title = f'{t["company"]} | {SEO_HOME[lang]}' if file == 'index.html' else f'{title} | {t["short"]}'
    seo = ''
    if SITE_URL:
        seo = (f'<link rel="canonical" href="{url(lang, file)}">\n'
               f'<link rel="alternate" hreflang="ar" href="{url("ar", file)}">\n'
               f'<link rel="alternate" hreflang="en" href="{url("en", file)}">\n'
               f'<link rel="alternate" hreflang="zh" href="{url("zh", file)}">\n'
               f'<link rel="alternate" hreflang="x-default" href="{url("ar", file)}">\n'
               f'<meta property="og:url" content="{url(lang, file)}">\n')
    og = og or {}
    og_img = og.get('image') or (f'{SITE_URL}/assets/og-image.jpg' if SITE_URL else f'{up}assets/og-image.jpg')
    og_dims = '' if og.get('image') else '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
    og_more = ''.join(f'<meta property="og:locale:alternate" content="{LOCALE[L]}">\n' for L in LANGS if L != lang)
    if og.get('published'):
        og_more += f'<meta property="article:published_time" content="{og["published"]}">\n'
    robots_meta = '<meta name="robots" content="noindex, follow">\n' if noindex else '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">\n'
    font_pre = ''
    if file == 'index.html' and lang in ('ar', 'en'):
        font_pre = f'<link rel="preload" href="{up}assets/fonts/{"ubuntu-arabic-700" if lang == "ar" else "ubuntu-700"}.woff" as="font" type="font/woff" crossorigin>\n'
    org = {"@context": "https://schema.org", "@type": "Organization", "name": T['en']['company'], "alternateName": T['ar']['company'],
           "description": T['en']['tagline'], "telephone": PHONE, "logo": (SITE_URL + '/assets/logo.png') if SITE_URL else 'assets/logo.png',
           "address": {"@type": "PostalAddress", "addressLocality": "Atbara", "addressRegion": "River Nile State", "addressCountry": "SD"},
           "sameAs": [TRAINING_SITE] + [u for _, u, *_ in SOCIAL]}
    if SITE_URL: org["url"] = SITE_URL + '/'
    ld = ld_graph(lang, file, full_title, desc, crumb, h1, ld_extra) if SITE_URL else ''
    body = section_heads(body)
    html = f'''<!DOCTYPE html>
<html lang="{lang}" dir="{'rtl' if lang == 'ar' else 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(full_title)}</title>
<meta name="claude:search" content="{ {'ar':'Arabic','en':'English','zh':'Chinese'}[lang] } page of the Al-Ruba Development Co. Ltd. mining services website: {e(H[active_key(file)][1])}. Dark green and gold design with a geological cross-section motif, service cards and a WhatsApp request form. A corporate website for a mining, ore processing and laboratory services company.">
<meta name="description" content="{e(desc)}">
{robots_meta}<meta name="theme-color" content="#0f251c">
{seo}<meta property="og:type" content="{og.get('type', 'website')}">
<meta property="og:site_name" content="{e(t['company'])}">
<meta property="og:title" content="{e(full_title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{og_img}">
{og_dims}<meta property="og:image:alt" content="{e(t['company'])}">
<meta property="og:locale" content="{LOCALE[lang]}">
{og_more}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(full_title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{og_img}">
<link rel="icon" href="{up}assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="{up}assets/favicon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="{up}assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800{'&family=Noto+Sans+SC:wght@400;500;700;900' if lang == 'zh' else ''}&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{up}assets/site.css?v={ASSET_V}">
{font_pre}{ld}</head>
<body data-wa="{PHONE_RAW}">
<a class="skip" href="#main">{ {'ar':'تخطَّ إلى المحتوى','en':'Skip to content','zh':'跳至内容'}[lang] }</a>
<header class="top"><div class="bar">
<a class="brand" href="index.html" aria-label="{e(t['company'])}"><img src="{cms.asset(SITE.get('logo') or '/assets/logo-h.png', up)}" alt="{e(t['logo_alt'])}" width="685" height="120"><span>{e(t['company'])}<small>{e(t['company_alt'])}</small></span></a>
<button class="menu" id="menuBtn" aria-label="{t['menu']}" aria-expanded="false" aria-controls="nav"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
<nav class="nav" id="nav" aria-label="{t['main_nav']}">{nav}</nav>
{switch}
<a class="btn pri" href="contact.html">{t['request']}</a>
</div></header>
<main id="main">
{hero}
{body}
{role_dialog(t) if 'card role' in body else ''}{fback if hero_inner else ''}{ask_dialog(t) if 'class="ov"' in body else ''}
</main>
{cta_band}
<footer><div class="wrap fgrid">
<div class="fabout"><a class="lg" href="index.html"><img src="{cms.asset(SITE.get('logo_white') or '/assets/logo-h-white.png', up)}" alt="{e(t['company'])}" width="685" height="120"></a>
<p>{e(t['hero_lead'])}</p>
<div class="soc" aria-label="{t['follow']}">{''.join(f'<a href="{u}" target="_blank" rel="noopener" aria-label="{e(n[i])}" title="{e(n[i])}">{icon(k)}</a>' for k, u, *n in SOCIAL)}</div></div>
<nav class="fcol" aria-label="{t['footer_nav']}"><h2>{QLINKS}</h2>{QL_HTML}</nav>
<nav class="fcol" aria-label="{H['services_nav'][i]}"><h2>{H['services_nav'][i]}</h2>{''.join(f'<a href="{slink(x)}">{e(x["name"][i])}</a>' for x in VIS_BODY[:4])}{fmore(VIS_BODY[4:])}</nav>
<div class="fcol fcontact"><h2>{H['contact'][i]}</h2>
<p>{icon('pin')}<span>{e(t['hq'])}</span></p>
<p>{icon('phone')}<a href="tel:{PHONE_RAW and '+' + PHONE_RAW}" dir="ltr">{e(PHONE)}</a></p>
<p>{icon('chat')}<a href="https://wa.me/{PHONE_RAW}" target="_blank" rel="noopener">{t['wa_label']}</a></p>
<p>{icon('web')}<a href="{SITE_URL or 'index.html'}" dir="ltr">{(SITE_URL or '').replace('https://', '')}</a></p>
<a class="btn pri" href="contact.html">{t['request']}</a></div>
</div>
<div class="wrap fbot"><p>© <span id="yr">2026</span> {e(SITE.get('footer_' + lang) or SITE.get('footer_ar') or t['rights'])}</p><p class="fl"><a href="privacy.html">{PRIVACY[lang]['title']}</a>{flangs}</p></div>
</footer>
<script src="{up}assets/site.js?v={ASSET_V}"></script>
</body>
</html>
'''
    # إظهار/إخفاء الأقسام وصورها من اللوحة (content/sections.json). المفتاح: اسم الصفحة + رقم القسم بالترتيب
    if file in SEC_PAGES:
        stem = 'service' if file.startswith('service-') else file[:-5]
        n = [0]
        def _sec(m):
            if 'cta-band' in m.group(1):          # شريط «لديكم مشروع تعديني؟» المشترك بين الصفحات
                key, cfg = 'cta', (SECS.get('all') or {}).get('cta') or {}
            else:
                mid = re.search(r' id="([^"]+)"', m.group(1))
                if mid:   # مفتاح ثابت من معرّف القسم، لا يتغير بإضافة أقسام أو إخفائها
                    key = f'{stem}_{mid.group(1).replace("-", "_")}'
                else:
                    n[0] += 1
                    key = f'{stem}_{n[0]}'
                cfg = (SECS.get(stem) or {}).get(key) or {}
            if cfg.get('show') is False:
                return ''
            img = (cfg.get('image') or '').strip()
            fig = f'<figure class="secimg wrap"><img src="{cms.asset(img, up)}" alt="{e(cfg.get("alt_" + lang) or "")}" loading="lazy"></figure>' if img else ''
            return m.group(1) + f' data-sec="{key}">' + fig + m.group(3)
        html = re.sub(r'(<section class="band[^"]*"(?: id="[^"]*")?)(>)(.*?</section>)', _sec, html, flags=re.S)
    # شريط التواصل والتذييل مستطيل واحد: صورة الواجهة الرئيسية خلفهما معًا بتدرج لوني واحد
    _fimg = cms.asset(SITE.get('hero_image') or '', up) or (up + 'assets/front-1440.jpg')
    _m = re.search(r'\n?<section class="band deep" id="contact"[^>]*>.*?</section>\s*(?=</main>)', html, flags=re.S)
    _home_cta = ''
    if _m:   # في الرئيسية: ننقل قسم التواصل إلى ما بعد </main> ليجاور التذييل
        _home_cta = _m.group(0).strip(); html = html[:_m.start()] + '\n' + html[_m.end():]
        html = html.replace('</main>', '</main>\n' + _home_cta, 1)
    _start = html.find('<section class="band deep" id="contact"')
    if _start < 0: _start = html.find('<section class="band cta-band deep"')
    if _start < 0: _start = html.find('<footer>')
    _end = html.find('</footer>')
    if _start >= 0 and _end > _start:
        _end += len('</footer>')
        _bg = (f'background-image:linear-gradient(120deg,#5b4512d9 0%,#6e5418cc 30%,#7d6220c2 52%,#4f4a1ccc 76%,#1e3a2adb 100%),url(\'{_fimg}\')')
        html = html[:_start] + f'<div class="endzone" style="{_bg}">' + html[_start:_end] + '</div>' + html[_end:]
    # إزالة العناصر التي صارت فارغة بعد إخفاء نصها من اللوحة (عدا عناصر يملؤها JavaScript: لها id أو role أو data-)
    _keep = r'(?![^>]*\s(?:id|role|aria-live|data-[\w-]+)=)'
    html = re.sub(r'<(p|h[1-6]|small|li|span class="tag")' + _keep + r'(\s[^>]*)?>\s*</(?:p|h[1-6]|small|li|span)>', '', html)
    html = re.sub(r'<a class="btn[^"]*"' + _keep + r'[^>]*>\s*</a>', '', html)
    # ألوان النصوص المختارة من اللوحة (content/theme.json)
    if THEME_CSS: html = html.replace('</head>', THEME_CSS + '</head>', 1)
    # حماية الحقول: حدود طول وأنماط للهاتف والبريد (تكمّل التحقق في الخادم)
    def _harden(m):
        tag = m.group(0)
        if 'maxlength' in tag or re.search(r'type="(file|checkbox|radio|hidden|submit|date|number)"', tag): return tag
        if 'type="tel"' in tag: tag = tag[:-1] + ' maxlength="20" pattern="[\\d\\s+\\-\\(\\)]{7,20}" inputmode="tel">'
        elif 'type="email"' in tag: tag = tag[:-1] + ' maxlength="120">'
        else: tag = tag[:-1] + ' maxlength="160">'
        return tag
    html = re.sub(r'<input\b[^>]*>', _harden, html)
    html = re.sub(r'<textarea\b(?![^>]*maxlength)', '<textarea maxlength="4000"', html)
    # عنوان تمهيدي صغير فوق العنوان بدل سطر اللغة الثانية تحته (أسلوب المواقع المؤسسية)
    html = re.sub(r'(<(h[12])[^>]*>(?:(?!</h[12]>).)*?</\2>)\s*<p class="alt">.*?</p>', r'\1', html, flags=re.S)
    if CLEAN:
        html = clean_links(html)
    target = OUT / DIRN[lang] / file
    target.parent.mkdir(exist_ok=True)
    target.write_text(html, encoding='utf-8')

SHEAD = re.compile(r'(<section class="band)([^"]*)("[^>]*>)\s*(<div class="wrap(?: split)?"[^>]*>)\s*(<div class="body">|<div>)?\s*<h2>(.*?)</h2>(<p class="alt">.*?</p>)?', re.S)
SHEAD_TC = re.compile(r'(<section class="band)([^"]*)("[^>]*>)\s*(<div class="wrap(?: tc-grid)?"[^>]*>\s*(?:<div class="tc-grid">)?)\s*(<div class="tc-logo">.*?</div>)\s*<div class="tc-text">\s*()<h2>(.*?)</h2>(<p class="alt">.*?</p>)?', re.S)
def section_heads(body):
    """العنوان الرئيسي لكل قسم يوضع في شريط ملوّن بعرض الصفحة يفصل الأقسام"""
    def _sh(m):
        head = f'<div class="shead"><div class="shw"><h2>{m[6]}</h2>{m[7] or ""}</div></div>'
        if 'split' in m[4] and m[5]:   # قسم بعمودين: العنوان داخل العمود الأول ليحاذي العمود المجاور
            return f'{m[1]}{m[2]} sh{m[3]}{m[4]}{m[5]}{head.replace("shead", "shead in", 1)}'
        return f'{m[1]}{m[2]} sh{m[3]}{head}{m[4]}{m[5] or ""}'
    body = SHEAD.sub(_sh, body)
    # قسم مركز التدريب: العنوان بجوار الشعار، فيُنقل إلى الشريط أعلى القسم
    return SHEAD_TC.sub(lambda m: f'{m[1]}{m[2]} sh{m[3]}{m[4]}{m[5]}<div class="tc-text"><div class="shead in"><div class="shw"><h2>{m[7]}</h2>{m[8] or ""}</div></div>', body)

def active_key(file):
    return {'index.html':'home','about.html':'about','services.html':'services_nav','operations.html':'ops_nav','training.html':'training_nav','sectors.html':'sectors_nav','contact.html':'contact','blog.html':'blog_nav','join.html':'join','track.html':'track'}.get(file, 'blog_nav' if file.startswith('blog-') else 'services_nav')

def svc_card5(s, lang, up=''):
    """بطاقة محور خدمة: صورة أو أيقونة، العنوان، وصف مختصر، أبرز الخدمات الفرعية، اكتشف المزيد"""
    i = IX[lang]; x = X3[lang]
    arrow = '←' if lang == 'ar' else '→'
    fig = (f'<img src="{cms.asset(s["image"], up)}" alt="{e((s.get("image_alt") or ("","",""))[i])}" loading="lazy">' if s.get('image') else icon(s['icon']))
    subs = ''.join(f'<li>{e(b["title"][i])}</li>' for b in (s.get('subs') or [])[:4])
    return (f'<a class="sx" href="{slink(s)}"><div class="sxf{" ph" if not s.get("image") else ""}">{fig}</div>'
            f'<div class="sxb"><h3>{e(s["name"][i])}</h3><p>{e(s["intro"][i])}</p>{f"<ul>{subs}</ul>" if subs else ""}'
            f'<span class="sxm">{x["svc_explore"]} {arrow}</span></div></a>')

def proj_card(p_, lang, up=''):
    i = IX[lang]
    sv = SVC.get(p_['service'] if p_['service'].endswith('.html') else p_['service'] + '.html')
    fig = f'<img src="{cms.asset(p_["image"], up)}" alt="" loading="lazy">' if p_['image'] else icon(sv['icon'] if sv else 'mine')
    meta = ' · '.join(x for x in (p_['location'][i], p_['year']) if x)
    return (f'<article class="pj" data-cat="{e(sv["slug"] if sv else "")}"><div class="pjf{" ph" if not p_["image"] else ""}">{fig}</div>'
            f'<div class="pjb">{(f"<span class=pjc>" + e(sv["name"][i]) + "</span>") if sv else ""}<h3>{e(p_["title"][i])}</h3>'
            f'<p>{e(p_["summary"][i])}</p>{f"<small>{e(meta)}</small>" if meta else ""}</div></article>')

def svc_card(s, lang, tags=False):
    t = T[lang]; i = IX[lang]
    tg = f'<div class="tags" dir="ltr">{"".join(f"<span>{e(x)}</span>" for x in s["tags"])}</div>' if tags else ''
    arrow = '←' if lang == 'ar' else '→'
    img = f'<img class="cimg" src="/{s["image"].lstrip("/")}" alt="" loading="lazy">' if s.get('image') else ''
    return f'<a class="card svcc{" hasimg" if img else ""}" href="{slink(s)}">{img}<div class="ic">{icon(s["icon"])}</div><h3>{e(s["name"][i])}</h3><p>{e(s["intro"][i])}</p>{tg}<span class="more">{t["svc_more"]} {arrow}</span></a>'

def roles_block(t, lang):
    arrow = '←' if lang == 'ar' else '→'
    cards = ''.join(f'<button type="button" class="card role" data-role="{e(x)}"><h3>{e(x)}</h3><p>{e(y)}</p><span class="more">{t["role_cta"]} {arrow}</span></button>' for x, y in t['roles'])
    return f'<div><p class="hint">{t["roles_hint"]}</p><div class="cards c3" style="margin-top:12px">{cards}</div></div>'

def role_dialog(t):
    opts = ''.join(f'<option>{e(p)}</option>' for p in t['periods'])
    return f'''<dialog id="roleDlg" aria-labelledby="roleDlgT">
<form class="req" id="roleForm" novalidate>
<div class="dh full"><h2 id="roleDlgT">{t['dlg_title']}</h2><button type="button" class="x" id="roleClose" aria-label="{t['d_close']}">×</button></div>
<label class="full">{t['dlg_role']}<input id="rRole" readonly></label>
<label>{t['f_name']}<input id="rName" required autocomplete="name"></label>
<label>{t['f_org']}<input id="rOrg" autocomplete="organization"></label>
<label>{t['f_phone']}<input id="rPhone" type="tel" dir="ltr" autocomplete="tel"></label>
<label>{t['d_count']}<input id="rCount" type="number" min="1" inputmode="numeric" value="1"></label>
<label>{t['d_period']}<select id="rPeriod">{opts}</select></label>
<label>{t['d_site']}<input id="rSite"></label>
<label class="full">{t['d_notes']}<textarea id="rNotes"></textarea></label>
<button class="btn pri full" type="submit">{t['d_btn']}</button>
<div class="out" id="rOut" role="status" aria-live="polite"></div>
</form></dialog>'''

INTEG_SVC = [0, 0, 5, 2, 1, 3, 4, 6, 3]   # كل مرحلة من الحلول المتكاملة ← الخدمة المرتبطة بها
CHAIN_SVC = [0, 1, 2, 3, 4, 8]
FOCUS_SVC = [0, 1, 2, 3, 4, 6, 3, 8]
# روابط «مجالات تركيزنا» بالترتيب (محاور الخدمات الخمسة ثم بنك الكوادر ومركز التدريب)
FOCUS_LINKS = ['service-ore-assessment.html', 'service-processing.html', 'operations.html', 'service-metallurgical-lab.html', 'service-ehs.html', 'join.html', 'training.html', 'services.html']

def ov(kind, item, info='', link='', label=''):
    """زر شفاف يغطي العنصر: يفتح نافذة المعلومات والطلب"""
    attrs = f' data-k="{e(kind)}" data-i="{e(item)}"' + (f' data-info="{e(info)}"' if info else '') + (f' data-link="{e(link)}" data-linkt="{e(label)}"' if link else '')
    return f'<button type="button" class="ov"{attrs} aria-label="{e(item)}"></button>'

def ask_cards(items, kind, cta, lang, icons=None, cols='c3'):
    """بطاقات قابلة للضغط، ثلاث في كل صف"""
    arrow = '←' if lang == 'ar' else '→'
    out = []
    for n, x in enumerate(items):
        ic = f'<div class="ic">{icon(icons[n])}</div>' if icons else ''
        out.append(f'<div class="card ask li">{ic}<h3>{e(x)}</h3><span class="more">{cta} {arrow}</span>{ov(kind, x)}</div>')
    return f'<div class="cards {cols}" style="margin-top:14px">' + ''.join(out) + '</div>'

def ask_list(items, kind):
    """قائمة نقاط مختصرة؛ كل بند قابل للضغط لطلب المعلومات أو الخدمة"""
    tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>'
    return '<ul class="slist">' + ''.join(f'<li class="ask">{tick}<span>{e(x)}</span>{ov(kind, x)}</li>' for x in items) + '</ul>'

def sectors_partners(t, lang, pid=''):
    """القطاعات والشراكات: مستطيلان صغيران يتفرعان عند الضغط عليهما"""
    sc, sca = hd('sectors', lang); pt, pta = hd('partners', lang)
    sec = ''.join(f'<li class="ask">{icon(ic)}<span>{e(n)}</span>{ov(t["k_sector"], n)}</li>' for ic, n in t['sectors'])
    par = ''.join(f'<li class="ask">{e(x)}{ov(t["k_partner"], x)}</li>' for x in t['partners'])
    idattr = f' id="{pid}"' if pid else ''
    chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
    return (f'<div class="spx">'
            f'<details class="spg"><summary><span class="sic">{icon("search")}</span><span class="st"><b>{sc}</b><small>{len(t["sectors"])} · {sca}</small></span>{chev}</summary>'
            f'<ul class="chips">{sec}</ul></details>'
            f'<details class="spg par"{idattr}><summary><span class="sic">{icon("people")}</span><span class="st"><b>{pt}</b><small>{len(t["partners"])} · {pta}</small></span>{chev}</summary>'
            f'<ul class="chips">{par}</ul><a class="btn pri" href="contact.html">{t["partners_btn"]}</a></details></div>')

def link_kind(u):
    u = u.lower()
    for k, d in (('linkedin', 'linkedin.com'), ('facebook', 'facebook.com'), ('x', 'x.com'), ('x', 'twitter.com'), ('rg', 'researchgate.net'), ('youtube', 'youtube.com')):
        if d in u: return k
    return 'web'

LINK_NAMES = {'linkedin': 'LinkedIn', 'facebook': 'Facebook', 'x': 'X', 'rg': 'ResearchGate', 'youtube': 'YouTube', 'web': 'Website'}

def author_box(p, t, lang, up):
    """بطاقة الكاتب أسفل المقال: الصورة، الاسم، النبذة، وروابط حساباته"""
    i = IX[lang]
    team = p.get('team', p['author'][0].strip() == 'فريق الربى الفني')
    name = p['author'][i]
    bio = p['author_bio'][min(i, len(p['author_bio']) - 1)] if p.get('author_bio') else (t['team_bio'] if team else '')
    links = p.get('author_links') or ([(u) for _, u, *_ in SOCIAL] if team else [])
    if p.get('author_img'):
        av = f'<img src="{cms.asset(p["author_img"], up)}" alt="{e(name)}" width="72" height="72" loading="lazy">'
    elif team:
        av = f'<img src="{up}assets/logo.png" alt="{e(name)}" width="72" height="72" loading="lazy" class="logo">'
    else:
        av = f'<span>{e(name.strip()[:1])}</span>'
    soc = ''.join(f'<a href="{e(u)}" target="_blank" rel="noopener me" aria-label="{LINK_NAMES[link_kind(u)]}" title="{LINK_NAMES[link_kind(u)]}">{icon(link_kind(u))}</a>' for u in links)
    soc = f'<div class="soc">{soc}</div>' if soc else ''
    return f'<div class="author"><div class="av">{av}</div><div class="ab"><small>{t["about_author"]}</small><b>{e(name)}</b>{f"<p>{e(bio)}</p>" if bio else ""}{soc}</div></div>'

def asks(items, cls, kind, tag='ul'):
    return f'<{tag} class="{cls}">' + ''.join(f'<li class="ask">{e(x)}{ov(kind, x)}</li>' for x in items) + f'</{tag}>'

def integ_list(t, lang):
    i = IX[lang]; arrow = '←' if lang == 'ar' else '→'; out = []
    for n, (x, k) in enumerate(zip(t['integ'], INTEG_SVC), 1):
        sv = svc_at(k)
        out.append(f'<div class="card ask integ"><span class="n">{n}</span><h3>{e(x)}</h3><p>{t["ask_part"]} {e(sv["name"][i])}</p>'
                   f'<span class="more">{t["integ_cta"]} {arrow}</span>'
                   f'{ov(t["k_integ"], x, t["ask_part"] + " " + sv["name"][i] + " — " + sv["intro"][i], slink(sv), t["ask_more"])}</div>')
    return f'<p class="hint" style="margin-top:18px">{t["ask_hint"]}</p><div class="cards c3" style="margin-top:14px">' + ''.join(out) + '</div>'

def ask_dialog(t):
    return f'''<dialog id="askDlg" class="dlg" aria-labelledby="askK">
<form class="req" id="askForm" novalidate>
<div class="dh full"><p id="askK" class="ak"></p><button type="button" class="x" id="askClose" aria-label="{t['d_close']}">×</button></div>
<div class="full"><h2 id="askI"></h2><p id="askInfo" class="ainfo"></p><a id="askLink" class="alink" href="#"></a></div>
<label>{t['f_name']}<input id="aName" required autocomplete="name"></label>
<label>{t['f_org']}<input id="aOrg" autocomplete="organization"></label>
<label>{t['f_phone']}<input id="aPhone" type="tel" dir="ltr" autocomplete="tel"></label>
<label>{t['d_site']}<input id="aSite"></label>
<label class="full">{t['f_msg']}<textarea id="aMsg" placeholder="{e(t['f_ph'])}"></textarea></label>
<button class="btn pri full" type="submit">{t['ask_btn']}</button>
<div class="out" id="aOut" role="status" aria-live="polite"></div>
</form></dialog>'''

MONTHS = {'ar':['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'],
          'en':['January','February','March','April','May','June','July','August','September','October','November','December']}
def fdate(d, lang):
    y, m, dd = d.split('-')
    if lang == 'zh': return f'{y}年{int(m)}月{int(dd)}日'
    return f'{int(dd)} {MONTHS[lang][int(m)-1]} {y}'

def join_banner(t):
    return f'''<div class="jb"><div class="ic">{icon('upload')}</div><div><h3>{t['join_cta']}</h3><p>{t['join_cta_text']}</p></div><a class="btn pri" href="join.html">{t['join_btn']}</a></div>'''

def field(label, inner, full=False, req=False, t=None):
    star = f' <span class="rq" aria-hidden="true">*</span>' if req else ''
    return f'<label{" class=\"full\"" if full else ""}><span>{label}{star}</span>{inner}</label>'

def opts(items): return ''.join(f'<option>{e(x)}</option>' for x in items)

def file_field(label, name, accept, maxmb, t, req=False, multiple=False):
    star = ' <span class="rq" aria-hidden="true">*</span>' if req else ''
    return (f'<label class="full file"><span>{label}{star}</span>'
            f'<input type="file" name="{name}" accept="{accept}" data-max="{maxmb}"{" required" if req else ""}{" multiple" if multiple else ""}>'
            f'<small>{t["file_hint"]}: {maxmb} {t["mb"]}</small></label>')

def up_form(t, lang, kind, inner, btn):
    up = '' if lang == 'ar' else '../'
    return (f'<form class="req up" data-kind="{kind}" action="{up}api/submit" method="post" enctype="multipart/form-data" novalidate>'
            f'<input type="hidden" name="kind" value="{kind}"><input type="hidden" name="lang" value="{lang}">'
            f'<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'
            f'{inner}<p class="full priv">{icon("shield")}<span>{t["privacy_article" if kind == "article" else "tr_privacy" if kind == "trainer" else "privacy"]}</span></p>'
            f'<button class="btn pri full" type="submit">{btn}</button><div class="out full" role="status" aria-live="polite"></div></form>')

def trainer_dialog(t, lang):
    """نافذة الانضمام لقائمة مدربي المركز (ترسل إلى api/submit بنوع trainer)"""
    i = IX[lang]
    fields = ''.join(f'<option>{e(n)}</option>' for _, n, _, _, _ in t['fields'])
    inner = (f'<div class="dh full"><h2 id="trainerDlgT">{t["trainer_title"]}</h2><button type="button" class="x" data-close aria-label="{t["d_close"]}">×</button></div>'
      + f'<p class="full dlead">{e(t["trainer_lead"])}</p>'
      + field(t['f_name'], '<input name="name" required autocomplete="name">', req=True)
      + field(t['f_phone'], '<input name="phone" type="tel" dir="ltr" required autocomplete="tel">', req=True)
      + field(t['j_email'], '<input name="email" type="email" dir="ltr" required autocomplete="email">', req=True)
      + field(t['tr_field'], f'<select name="field" required><option value="">{t["tr_pick"]}</option>{fields}<option>{e(t["tr_other"])}</option></select>', req=True)
      + field(t['tr_topics'], f'<textarea name="topics" required rows="3" placeholder="{e(t["tr_topics_ph"])}"></textarea>', full=True, req=True)
      + field(t['tr_exp'], f'<select name="experience" required>{opts(t["tr_exps"])}</select>', req=True)
      + field(t['j_qual'], f'<select name="qualification">{opts(t["quals"])}</select>')
      + field(t['tr_mode'], f'<select name="mode">{opts(t["tr_modes"])}</select>')
      + field(t['j_city'], '<input name="city" autocomplete="address-level2">')
      + field(t['tr_links'], f'<textarea name="links" dir="auto" rows="2" maxlength="600" placeholder="{e(t["s_links_ph"])}"></textarea>', full=True)
      + file_field(t['j_cv'], 'cv', '.pdf,.doc,.docx', 5, t, req=True)
      + file_field(t['j_certs'], 'certs[]', '.pdf,.jpg,.jpeg,.png', 5, t, multiple=True)
      + field(t['j_notes'], '<textarea name="notes" rows="2"></textarea>', full=True)
      + f'<label class="full chk"><input type="checkbox" name="consent" value="yes" required><span>{t["tr_consent"]}</span></label>')
    return f'<dialog id="trainerDlg" class="updlg" aria-labelledby="trainerDlgT">{up_form(t, lang, "trainer", inner, t["trainer_btn"])}</dialog>'

def trainer_btn(t):
    return f'<button type="button" class="btn sec" data-open="trainerDlg">{icon("people")} {t["trainer_btn"]}</button>'

def track_link(t):
    return f'<p class="trlink">{icon("search")}<span>{t["tr_have"]}</span> <a href="track.html">{t["tr_link"]}</a></p>'

def views_badge(slug, lang, count=False):
    """أيقونة عدد مرات القراءة؛ تبقى مخفية حتى يرد العدد من الخادم"""
    lab = {'ar': 'مرات القراءة', 'en': 'Views', 'zh': '阅读次数'}[lang]
    up = '' if lang == 'ar' else '../'
    return (f'<span class="views" data-slug="{slug}" data-api="{up}api/views"{" data-count" if count else ""} title="{lab}" hidden>'
            f'{icon("eye")}<b>0</b><span class="sr">{lab}</span></span>')

def post_card(p, lang):
    t = T[lang]; i = IX[lang]; up = '' if lang == 'ar' else '../'
    arrow = '←' if lang == 'ar' else '→'
    fig = f'<img src="{cms.asset(p["img"], up)}" alt="" loading="lazy" width="900" height="406">' if p['img'] else f'<div class="ph">{STRATA}</div>'
    return (f'<a class="card post" href="{p["slug"]}" data-cat="{p["cat"]}"><div class="pfig">{fig}</div><div class="pb">'
            f'<span class="pc">{t["cats"][p["cat"]]}</span><h3>{e(p["title"][i])}</h3><p>{e(p["summary"][i])}</p>'
            f'<span class="pm">{fdate(p["date"], lang)} · {p["mins"]} {t["min_read"]}{views_badge(p["slug"], lang)}</span><span class="more">{t["read_more"]} {arrow}</span></div></a>')

ACT_HEAD = {'ar': ('أنشطتنا', 'Our activities'), 'en': ('Our activities', 'أنشطتنا'), 'zh': ('我们的动态', 'Our activities')}
ACT_UI = {'ar': ('السابق', 'التالي', 'مقال'), 'en': ('Previous', 'Next', 'Article'), 'zh': ('上一个', '下一个', '文章')}

def activities_strip(lang, up):
    """شريط «أنشطتنا» المتحرك بهيئة شريط فيلم: بنود من اللوحة ثم أحدث المقالات"""
    i = IX[lang]; h, alt = ACT_HEAD[lang]; prev, nxt, art = ACT_UI[lang]
    cards = []
    for a in ACTS:
        fig = f'<img src="{cms.asset(a["image"], up)}" alt="" loading="lazy">' if a['image'] else icon(a['icon'])
        dt = f'<span class="fd">{fdate(a["date"], lang)}</span>' if re.fullmatch(r'\d{4}-\d{2}-\d{2}', a['date']) else ''
        ext = ' target="_blank" rel="noopener"' if a['link'].startswith('http') else ''
        tag = f'<span class="ftag">{e(a["tag"][i])}</span>' if a['tag'][i] else ''
        cards.append(f'<a class="fcard" href="{e(a["link"])}"{ext}><div class="ff{" ph" if a["image"] else ""}">{fig}{tag}</div><div class="fb"><h3>{e(a["title"][i])}</h3>{dt}</div></a>')
    for p in POSTS[:ACT_LATEST]:
        fig = f'<img src="{cms.asset(p["img"], up)}" alt="" loading="lazy">' if p['img'] else icon('pen')
        cards.append(f'<a class="fcard" href="{p["slug"]}"><div class="ff{" ph" if p["img"] else ""}">{fig}<span class="ftag">{art}</span></div><div class="fb"><h3>{e(p["title"][i])}</h3><span class="fd">{fdate(p["date"], lang)}</span></div></a>')
    if not cards: return ''
    return (f'<section class="band acts-band" id="acts"><div class="wrap"><h2>{h}</h2><p class="alt">{alt}</p>'
            f'<div class="film" data-film><button class="fnav fprev" type="button" aria-label="{prev}">{ARR_PREV}</button>'
            f'<div class="ftrack" tabindex="0">{"".join(cards)}</div>'
            f'<button class="fnav fnext" type="button" aria-label="{nxt}">{ARR_NEXT}</button></div></div></section>')

ARR_PREV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
ARR_NEXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>'

def gold_widget(t, up):
    """بطاقة سعر الذهب العالمي على صورة الواجهة: تقرأ السعر من api/gold وتتبدّل بين الأونصة وعيار 24 و21"""
    rows = ''.join(f'<div class="gr" data-k="{k}"><b></b><span>{t[lbl]}</span></div>' for k, lbl in (('oz', 'gold_oz'), ('g24', 'gold_24'), ('g21', 'gold_21')))
    coin = ('<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="gcg" x1="0" y1="0" x2="1" y2="1">'
            '<stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#f2a541"/><stop offset="1" stop-color="#b7791f"/></linearGradient></defs>'
            '<circle cx="20" cy="20" r="18" fill="url(#gcg)"/><circle cx="20" cy="20" r="13.5" fill="none" stroke="#fff6" stroke-width="1.5"/>'
            '<text x="20" y="25" text-anchor="middle" font-size="12" font-weight="800" fill="#6b4300" font-family="Arial">Au</text></svg>')
    if ((SECS.get('all') or {}).get('gold') or {}).get('show') is False: return ''
    return (f'<div class="gold" data-api="{up}api/gold" title="{t["gold_note"]}" hidden>'
            f'<span class="gi">{coin}</span><div class="gb"><small>{t["gold_title"]}</small><div class="gw">{rows}</div>'
            f'<em class="gt" data-pre="{t["gold_upd"]}"></em></div></div>')

def ticker(t, lang):
    """شريط آخر المستجدات: أحدث مقالين ثم أخبار الموقع"""
    i = IX[lang]
    items = [(p['slug'], f"{t['news_post']} {p['title'][i]}") for p in POSTS[:NEWS_LATEST]] + [(h, x[i]) for h, x in NEWS]
    def one(h, x):
        ext = ' target="_blank" rel="noopener"' if h.startswith('http') else ''
        return f'<li><a href="{h}"{ext}>{e(x)}</a></li>'
    row = ''.join(one(h, x) for h, x in items)
    if ((SECS.get('all') or {}).get('news') or {}).get('show') is False: return ''
    return (f'<div class="news" role="region" aria-label="{t["news_label"]}"><span class="nl">{t["news_label"]}</span>'
            f'<div class="nv"><div class="nt"><ul>{row}</ul><ul aria-hidden="true">{row.replace("<a ", "<a tabindex=\"-1\" ")}</ul></div></div></div>')

def lis(items, cls): return f'<ul class="{cls}">' + ''.join(f'<li>{e(x)}</li>' for x in items) + '</ul>'

def route(t): return f'<p class="hint dk" style="margin-top:18px">{t["ask_hint"]}</p><ol class="route">' + ''.join(f'<li class="ask"><span class="st">{k+1}</span><h3>{e(a)}</h3><p>{e(b)}</p>{ov(t["k_route"], a, b)}</li>' for k, (a, b) in enumerate(t['route'])) + '</ol>'

def fields_cards(t, lang):
    return '<div class="cards c3">' + ''.join(f'<a class="card{" hasimg" if im else ""}" href="{u}" target="_blank" rel="noopener">{f'<img class="cimg" src="/{im.lstrip("/")}" alt="" loading="lazy">' if im else ''}<div class="ic">{icon(ic)}</div><h3>{e(n)}</h3><p class="alt">{e(a)}</p><p>{e(d)}</p><span class="more">{t["field_more"]} ↗</span></a>' for (ic, n, a, d, u), im in zip(t['fields'], t.get('fields_img') or [''] * len(t['fields']))) + '</div>'

def iso_block(t):
    return f'''<div class="iso"><div><h3>{e(t['iso_title'])}</h3><p>{e(t['quality_text'])} {e(t['iso_note'])}</p></div>
<div class="isos">{''.join(f'<div><b>{bdi(a)}</b><span>{e(b)}</span></div>' for a, b in t['iso'])}</div></div>'''

def form(t, lang, title=True):
    i = IX[lang]
    opts = ''.join(f'<option value="{e(s["name"][0])}">{e(s["name"][i])}</option>' for s in VIS) + f'<option value="partner">{t["opt_partner"]}</option><option value="other">{t["opt_other"]}</option>'
    return f'''<form class="req" id="reqForm" novalidate>
{f'<h2>{t["form_title"]}</h2>' if title else ''}
<label>{t['f_name']}<input id="fName" required autocomplete="name"></label>
<label>{t['f_org']}<input id="fOrg" autocomplete="organization"></label>
<label>{t['f_phone']}<input id="fPhone" type="tel" dir="ltr" autocomplete="tel"></label>
<label>{t['f_svc']}<select id="fSvc">{opts}</select></label>
<label class="full">{t['f_msg']}<textarea id="fMsg" required placeholder="{e(t['f_ph'])}"></textarea></label>
<button class="btn pri full" type="submit">{t['f_btn']}</button>
<div class="out" id="out" role="status" aria-live="polite"></div>
</form>'''

def info(t, lang='ar'):
    return f'''<div class="info">
<div class="card"><div class="ic">{icon('pin')}</div><div><b>{t['hq_label']}</b><span class="v">{e(t['hq'])}</span><br><a class="map" href="https://www.google.com/maps/search/?api=1&amp;query=Atbara%2C%20Sudan" target="_blank" rel="noopener">{t['map']} ↗</a></div></div>
<div class="card"><div class="ic">{icon('phone')}</div><div><b>{t['phone_label']}</b><a class="v" href="tel:+{PHONE_RAW}"><bdi dir="ltr">{PHONE}</bdi></a></div></div>
<div class="card"><div class="ic">{icon('chat')}</div><div><b>{t['wa_label']}</b><a class="v" href="https://wa.me/{PHONE_RAW}"><bdi dir="ltr">{PHONE}</bdi></a></div></div>
{email_card(lang)}
<div class="card"><div class="ic">{icon('web')}</div><div><b>{t['follow']}</b><span class="csoc">{''.join(f'<a href="{u}" target="_blank" rel="noopener" aria-label="{e(n[IX[lang]])}">{icon(k)}<span>{e(n[IX[lang]])}</span></a>' for k, u, *n in SOCIAL)}</span></div></div>
</div>'''

def email_card(lang):
    """البريد الرسمي يظهر فقط إذا أُضيف في لوحة التحكم (الإعدادات العامة ← البريد الإلكتروني الرسمي)"""
    em = (SITE.get('email') or '').strip()
    if not em: return ''
    lab = {'ar': 'البريد الإلكتروني', 'en': 'Email', 'zh': '电子邮件'}[lang]
    return f'<div class="card"><div class="ic">{icon("chat")}</div><div><b>{lab}</b><a class="v" href="mailto:{e(em)}" dir="ltr">{e(em)}</a></div></div>'

def build(lang):
    t = T[lang]; i = IX[lang]
    arrow = '←' if lang == 'ar' else '→'
    up = '' if lang == 'ar' else '../'

    # ---------- الرئيسية ----------
    # صورة الواجهة: الافتراضية بثلاثة أحجام، أو صورة تُختار من لوحة التحكم (content/site.json)
    hero_img = SITE.get('hero_image') or ''
    if hero_img:
        src = cms.asset(hero_img, up)
        alt = SITE.get('hero_alt_' + lang) or SITE.get('hero_alt_ar') or t['front_alt']
        pic = f'<img src="{src}" alt="{e(alt)}" fetchpriority="high" decoding="async">'
        pic += f'<style>#contact.deep{{background-image:linear-gradient(180deg,#0f251ceb 0%,#0f251cd1 45%,#0f251ceb 100%),url("{src}")}}</style>'
    else:
        pic = f'''<picture>
<source type="image/webp" srcset="{up}assets/front-900.webp 900w, {up}assets/front-1440.webp 1440w, {up}assets/front-1672.webp 1672w" sizes="100vw">
<img src="{up}assets/front-1440.jpg" srcset="{up}assets/front-900.jpg 900w, {up}assets/front-1440.jpg 1440w, {up}assets/front-1672.jpg 1672w" sizes="100vw" width="1672" height="941" alt="{e(t['front_alt'])}" fetchpriority="high" decoding="async">
</picture>'''
    hero = f'''<section class="hero">
<div class="fig photo">{pic}</div>
{ticker(t, lang)}
{gold_widget(t, up)}
<div class="txt"><h1>{e(t['company'])}</h1><p class="tag">{e(t['tagline'])}</p><p class="d">{e(t['hero_lead'])}</p>
<div class="acts"><a class="btn pri" href="contact.html">{t['request']}</a><a class="btn sec" href="services.html">{t['btn_services']}</a></div></div>
</section>'''
    a, b = hd('about', lang); va = hd('vision', lang)[0]; mi = hd('mission', lang)[0]
    sv, sva = hd('services', lang); op, opa = hd('ops', lang); wf, wfa = hd('workforce', lang)
    ig, iga = hd('integ', lang); tr, tra = hd('training', lang); vl, vla = hd('values', lang)
    sc, sca = hd('sectors', lang); pt, pta = hd('partners', lang); fl, fla = hd('fields', lang)
    # الرئيسية المختصرة: من نحن + لماذا الربى، الخدمات، التشغيل، المركز، أحدث المقالات، دعوة للتواصل
    stats = [x for x in (SITE.get('stats') or []) if (x or {}).get('value')]
    stats_html = ('<div class="hstats">' + ''.join(
        f'<div><b>{e(x["value"])}</b><span>{e(x.get("label_" + lang) or x.get("label_ar") or "")}</span></div>' for x in stats) + '</div>') if stats else ''
    why = ''.join(f'<div class="why"><div class="ic">{icon(ic)}</div><div><h3>{e(ti)}</h3><p>{e(tx)}</p></div></div>' for ic, ti, tx in t['why'])
    steps = ''.join(f'<li><span>{n}</span>{e(x)}</li>' for n, (x, _) in enumerate(t['route'], 1))
    latest = POSTS[:3]
    blog_html = ''
    if latest:
        blog_html = (f'<section class="band"><div class="wrap"><h2>{H["blog"][i]}</h2><p class="alt">{hd("blog", lang)[1]}</p>'
                     f'<div class="cards c3 hposts">{"".join(post_card(p, lang) for p in latest)}</div>'
                     f'<p class="hmore"><a class="btn sec" href="blog.html">{t["all_posts"]} {arrow}</a></p></div></section>')
    wa_svg = ('<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4.5C9.6 4.5 4.5 9.4 4.5 15.6c0 2.2.6 4.2 1.7 6L4.6 27.5l6.1-1.6c1.6.9 3.4 1.3 5.3 1.3 6.4 0 11.5-5 11.5-11.2S22.4 4.5 16 4.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>'
              '<path d="M12.3 10.6c.4 0 .7 0 .9.6l1.1 2.6c.1.3 0 .6-.2.8l-.8.9c.9 1.7 2.2 3 3.9 3.9l.9-.8c.2-.2.5-.3.8-.2l2.6 1.1c.6.2.6.5.6.9 0 1.4-1.3 2.3-2.4 2.3-4.2-.3-8.3-4.4-8.6-8.6 0-1.1.9-2.4 2.3-2.4z" fill="currentColor"/></svg>')
    x = X3[lang]
    sect = ''.join(f'<li>{icon(ic)}<span>{e(n)}</span></li>' for ic, n in t['sectors'])
    roles = ''.join(f'<div class="xp"><h3>{e(a_)}</h3><p>{e(b_)}</p></div>' for a_, b_ in x['exp_items'])
    ehs = SVC.get('service-ehs.html')
    isos = ''.join(f'<li><b dir="ltr">{e(c)}</b><span>{e(n)}</span></li>' for c, n in t['iso'])
    home = f'''<section class="band" id="h-about"><div class="wrap">
<div class="hsplit">
<div class="hbody"><h2>{a}</h2><p class="alt">{b}</p><p class="lead">{e(t['about_short'])}</p>{stats_html}
<p class="hmore"><a class="lnk" href="about.html">{t['about_more']} {arrow}</a></p></div>
<div class="hwhy"><h2 class="wt">{e(t['why_title'])}</h2><p class="alt">{e(T[LANGS[ALT[lang]]]['why_title'])}</p><div class="whys">{why}</div></div>
</div></div></section>
<section class="band soft" id="h-services"><div class="wrap">
<h2>{sv}</h2><p class="alt">{x['svc_e']}</p><p class="lead">{t['svc_lead']}</p>
<div class="sxs" id="sxsHome">{''.join(svc_card5(s, lang, up) for s in VIS_BODY)}</div>{f'<button class="sxmore" type="button" aria-controls="sxsHome" aria-expanded="false" data-m="{ {"ar":"عرض المزيد","en":"Show more","zh":"显示更多"}[lang] }" data-l="{ {"ar":"عرض أقل","en":"Show less","zh":"收起"}[lang] }">{ {"ar":"عرض المزيد","en":"Show more","zh":"显示更多"}[lang] }</button>' if len(VIS_BODY) > 3 else ''}
</div></section>
<section class="band" id="h-expertise"><div class="wrap">
<div class="hrow"><h2>{x['exp_t']}</h2><a class="glow" href="consultants.html">{x['cons_t']}</a></div><p class="lead">{x['exp_l']}</p>
<div class="xps">{roles}</div>
</div></section>
{'' if not PROJECTS else f'<section class="band soft" id="h-projects"><div class="wrap"><h2>{x["proj_t"]}</h2><p class="alt">{x["proj_e"]}</p><p class="lead">{x["proj_l"]}</p><div class="pjs">{"".join(proj_card(p_, lang, up) for p_ in PROJECTS[:3])}</div><p class="hmore"><a class="lnk" href="projects.html">{x["proj_all"]} {arrow}</a></p></div></section>'}
<section class="band{' soft' if not PROJECTS else ''}" id="h-twin"><div class="wrap htwin">
<div class="tw"><img class="twl" src="{cms.asset(SITE.get('training_logo') or '/assets/training-logo.png', up)}" alt="{e(t['tc_logo_alt'])}" width="720" height="429" loading="lazy">
<h2>{tr}</h2><p class="alt">{tra}</p><p class="lead">{e(t['training_short'])}</p>
<div class="acts"><a class="btn pri" href="training.html">{x['tc_more']}</a><a class="btn sec" href="{TRAINING_SITE}" target="_blank" rel="noopener">{x['tc_btn']} ↗</a></div></div>
<div class="tw"><span class="twi">{icon('people')}</span>
<h2>{x['bank_t']}</h2><p class="alt">{x['bank_e']}</p><p class="lead">{e(t['join_intro'])}</p>
<div class="acts"><a class="btn pri" href="join.html">{x['bank_btn']}</a><a class="btn sec" href="operations.html#workforce">{x['bank_req']}</a></div></div>
</div></section>
{activities_strip(lang, up)}
<section class="band deep" id="contact"><div class="wrap">
<h2 class="hprom">{e(t['promise'])}</h2>
<div class="cta-hot"><div><h3>{t['cta_title']}</h3><p>{t['cta_text']}</p></div>
<div class="acts"><a class="btn" href="contact.html">{t['request']}</a><a class="wa-ic" href="https://wa.me/{PHONE_RAW}" aria-label="{t['wa_label']}" title="{t['wa_label']}">{wa_svg}</a></div></div>
</div></section>'''
    page(lang, 'index.html', t['company'], t['meta']['home'], home, hero=hero, active='index.html')

    # ---------- من نحن ----------
    q, qa = hd('quality', lang); fu, fua = hd('future', lang)
    about = f'''<section class="band"><div class="wrap split">
<div class="body"><h2>{e(t['about_head'])}</h2>{''.join(f'<p class="lead">{p}</p>' for p in t['about_p'])}</div>
<div class="panel"><h3>{t['focus_title']}</h3><ul class="ticks">{''.join(f'<li><a href="{l_}">{e(x)}</a></li>' for x, l_ in zip(t['focus'], FOCUS_LINKS))}</ul></div>
</div></section>
<section class="band soft"><div class="wrap"><div class="cards c2" style="margin-top:0">
<div class="card"><div class="ic">{icon('search')}</div><h3>{va}</h3><p>{e(t['vision'])}</p></div>
<div class="card"><div class="ic">{icon('gear')}</div><h3>{mi}</h3><p>{e(t['mission'])}</p></div>
</div></div></section>
<section class="band" id="goals"><div class="wrap">
<h2>{X3[lang]['goals_t']}</h2><p class="alt">{X3[lang]['goals_e']}</p>
<ol class="goals">{''.join(f'<li><span>{n:02d}</span><p>{e(g_)}</p></li>' for n, g_ in enumerate([g_.strip() for g_ in X3[lang]['goals'].split(chr(10)) if g_.strip()], 1))}</ol>
</div></section>
<section class="band soft" id="values"><div class="wrap">
<h2>{vl}</h2><p class="alt">{vla}</p>
<div class="cards vals">{''.join(f'<div class="card"><h3>{e(x)}</h3><p>{e(y)}</p></div>' for x, y in t['values'])}</div>
</div></section>
<section class="band soft" id="method"><div class="wrap">
<h2>{X3[lang]['meth_t']}</h2><p class="alt">{X3[lang]['meth_e']}</p><p class="lead">{X3[lang]['meth_l']}</p>
<ol class="msteps">{''.join(f'<li><span>{n:02d}</span><h3>{e(x_)}</h3><p>{e(y_)}</p></li>' for n, (x_, y_) in enumerate(t['route'], 1))}</ol>
</div></section>
<section class="band" id="expertise"><div class="wrap">
<div class="hrow"><h2>{X3[lang]['exp_t']}</h2><a class="glow" href="consultants.html">{X3[lang]['cons_t']}</a></div><p class="lead">{X3[lang]['exp_l']}</p>
<div class="xps">{''.join(f'<div class="xp"><h3>{e(a_)}</h3><p>{e(b_)}</p></div>' for a_, b_ in X3[lang]['exp_items'])}</div>
</div></section>
<section class="band soft" id="quality"><div class="wrap split">
<div><h2>{q}</h2><p class="alt">{qa}</p><p class="lead">{e(t['quality_text'])}</p>{lis(t['quality_items'], 'ticks')}</div>
<div><h3>{e(t['iso_title'])}</h3>
<div class="isos" style="margin-top:18px">{''.join(f'<div><b>{bdi(x)}</b><span>{e(y)}</span></div>' for x, y in t['iso'])}</div>
<p style="color:var(--mute);font-size:15px;margin-top:12px">{e(t["iso_note"])}</p></div>
</div></section>
<section class="band"><div class="wrap split">
<div><h2>{fu}</h2><p class="alt">{fua}</p><p class="lead">{e(t['future_text'])}</p></div>
<div class="panel"><h3>{e(t['promise'])}</h3><p>{t['hq_label']}: {e(t['hq'])}</p></div>
</div></section>'''
    page(lang, 'about.html', a, t['meta']['about'], about, h1=a, alt=b, intro=t['about_intro'], mark='people', active='about.html')

    # ---------- الخدمات ----------
    services = f'''<section class="band"><div class="wrap">
<h2>{t['services_head']}</h2><p class="lead">{t['services_page_lead']}</p>
<div class="sxs">{''.join(svc_card5(s, lang, up) for s in VIS_BODY)}</div>
</div></section>'''
    page(lang, 'services.html', H['services_nav'][i], t['meta']['services'], services, h1=sv, alt=sva, intro=t['services_intro'], mark='search', active='services.html')

    # ---------- المشاريع والخبرات (تُضاف من لوحة التحكم) ----------
    x = X3[lang]
    cats = [s_ for s_ in VIS_BODY if any((p_['service'] if p_['service'].endswith('.html') else p_['service'] + '.html') == s_['slug'] for p_ in PROJECTS)]
    chips = (f'<div class="filters pjf-bar" role="group"><button type="button" class="on" data-pf="">{x["all_cat"]}</button>'
             + ''.join(f'<button type="button" data-pf="{s_["slug"]}">{e(s_["name"][i])}</button>' for s_ in cats) + '</div>') if len(cats) > 1 else ''
    grid = f'<div class="pjs" id="pjGrid">{"".join(proj_card(p_, lang, up) for p_ in PROJECTS)}</div>' if PROJECTS else f'<p class="lead pjempty">{x["proj_empty"]}</p><p class="hmore"><a class="lnk" href="contact.html">{t["request"]} {arrow}</a></p>'
    projects = f'''<section class="band"><div class="wrap">
{chips}{grid}
</div></section>'''
    page(lang, 'projects.html', H['projects_nav'][i], x['proj_l'], projects, h1=H['projects_nav'][i], alt=H['projects_nav'][ALT[lang]], intro=x['proj_l'], mark='mine', active='projects.html', noindex=not PROJECTS)

    # ---------- المستشارون (يُضافون من لوحة التحكم) ----------
    def cons_card(c_):
        ph = f'<img src="{cms.asset(c_["photo"], up)}" alt="{e(c_["name"][i])}" loading="lazy">' if c_['photo'] else '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>'
        li = f'<a class="cnl" href="{e(c_["linkedin"])}" target="_blank" rel="noopener" aria-label="LinkedIn">{icon("linkedin")}</a>' if c_['linkedin'] else ''
        secs = ''.join(f'<div class="cns2"><h4>{X3[lang][hk]}</h4><ul>' + ''.join(f'<li>{e(v)}</li>' for v in c_['lists'][k][i]) + '</ul></div>'
                       for k, hk in (('quals', 'cons_qual'), ('positions', 'cons_pos'), ('expertise', 'cons_exp'), ('certs', 'cons_cert')) if c_['lists'][k][i])
        return (f'<article class="cn{" wide" if secs else ""}"><div class="cnp{" ph" if not c_["photo"] else ""}">{ph}</div><div class="cnb"><h3>{e(c_["name"][i])}</h3>'
                f'{("<span class=cnr>" + e(c_["role"][i]) + "</span>") if c_["role"][i] else ""}{("<p>" + e(c_["bio"][i]) + "</p>") if c_["bio"][i] else ""}'
                f'{("<div class=cnx>" + secs + "</div>") if secs else ""}{li}</div></article>')
    cgrid = f'<div class="cns">{"".join(cons_card(c_) for c_ in CONSULTANTS)}</div>' if CONSULTANTS else f'<p class="lead pjempty">{X3[lang]["cons_empty"]}</p>'
    cons = f'''<section class="band"><div class="wrap">{cgrid}</div></section>'''
    page(lang, 'consultants.html', X3[lang]['cons_t'], X3[lang]['cons_l'], cons, h1=X3[lang]['cons_t'], intro=X3[lang]['cons_l'], mark='people', active='about.html', noindex=not CONSULTANTS)

    # ---------- صفحات الخدمات ----------
    detail = [s for s in VIS if s['slug'] not in cms.SPECIAL_SVC]
    for k, s in enumerate(detail):
        side = ''.join(f'<li><a href="{x["slug"]}"{" aria-current=\"page\"" if x is s else ""}>{e(x["name"][i])}</a></li>' for x in VIS_BODY)
        x = X3[lang]
        if s.get('subs'):
            groups = '<div class="subs">' + ''.join(
                f'<article class="sub ask">' + (f'<figure><img src="{cms.asset(b["image"], up)}" alt="" loading="lazy"></figure>' if b['image'] else '')
                + f'<div class="sbb"><span class="sbn">{n:02d}</span><h2>{e(b["title"][i])}</h2><p>{e(b["desc"][i])}</p><span class="sbm">{x["sub_req"]} {arrow}</span></div>'
                + ov(s['name'][i], b['title'][i], b['desc'][i], b['link'], x['tc_more'] if b['link'] == 'training.html' else H['bank_nav'][i] if b['link'] == 'join.html' else t['svc_more']) + '</article>'
                for n, b in enumerate(s['subs'], 1)) + '</div>'
        else:
            groups = '<div class="sgroups">' + ''.join(f'<div class="sg"><h2>{e(gt[i])}</h2>{ask_list(items[i], s["name"][i])}</div>' for gt, items in (s['groups'] or [])) + '</div>'
        rel = [p_ for p_ in PROJECTS if (p_['service'] if p_['service'].endswith('.html') else p_['service'] + '.html') == s['slug']]
        if rel:
            groups += f'<div class="group"><h2>{x["related"]}</h2><div class="pjs">{"".join(proj_card(p_, lang, up) for p_ in rel[:6])}</div></div>'
        tech = f'<div class="group"><h2>{e(s["tech"][0][i])}</h2><div class="chips">{"".join(f"<span class=\"ask\" dir=\"ltr\">{e(x)}{ov(s['name'][i] + ' – ' + t['k_tech'], x)}</span>" for x in s["tech"][1])}</div></div>' if s['tech'] else ''
        prev = detail[k-1] if k > 0 else None; nxt = detail[k+1] if k < len(detail) - 1 else None
        back = '→' if lang == 'ar' else '←'
        pager = f'<nav class="pager" aria-label="{t["services_label"]}">' + (f'<a href="{prev["slug"]}"><small>{back} {t["prev"]}</small><b>{e(prev["name"][i])}</b></a>' if prev else '<span></span>') + (f'<a class="nx" href="{nxt["slug"]}"><small>{t["next"]} {arrow}</small><b>{e(nxt["name"][i])}</b></a>' if nxt else '') + '</nav>'
        body = f'''<section class="band"><div class="wrap svc-layout">
<div><p class="hint">{t['ask_hint']}</p>{groups}{tech}{pager}</div>
<aside class="side">
<div class="box cta"><h3>{t['svc_req_title']}</h3><p>{t['svc_req_text']}</p><a class="btn pri" href="contact.html">{t['svc_req_btn']}</a></div>
<div class="box"><h3>{H['services_nav'][i]}</h3><ul>{side}</ul></div>
</aside></div></section>'''
        img_abs = (SITE_URL + '/' + s['image'].lstrip('/')) if s.get('image') else None
        svc_ld = [{"@type": "Service", "name": s['name'][i], "description": s['intro'][i], "serviceType": s['name'][1],
                   "provider": {"@id": ORG_ID}, "areaServed": {"@type": "Country", "name": "Sudan"}, "url": url(lang, s['slug']),
                   "inLanguage": lang, **({"image": img_abs} if img_abs else {})}]
        page(lang, s['slug'], s['name'][i], s['intro'][i], body, h1=s['name'][i], alt=s['name'][ALT[lang]], intro=s['intro'][i],
             crumb=[('services.html', H['services_nav'][i])], og={'image': img_abs}, ld_extra=svc_ld, mark=s['icon'], mark_img=s.get('image'), mark_alt=(s.get('image_alt') or ('', '', ''))[i], active='services.html')

    # ---------- تشغيل المصانع ----------
    ops = f'''<section class="band"><div class="wrap">
<h2>{t['ops_steps_title']}</h2><p class="lead">{t['ops_steps_lead']}</p>
{route(t)}
<p class="result"><b>{t['result_label']}</b> {e(t['result'])}</p>
</div></section>
<section class="band" id="workforce"><div class="wrap">
<h2>{wf}</h2><p class="alt">{wfa}</p><p class="lead">{e(t['workforce_lead'])}</p>
<div style="margin-top:28px">{roles_block(t, lang)}</div>
<h3 class="sub">{t['models_title']}</h3>{ask_cards(t['models'], t['k_models'], t['cta_model'], lang)}
{join_banner(t)}</div></section>'''
    page(lang, 'operations.html', H['ops_nav'][i], t['meta']['ops'], ops, h1=op, alt=opa, intro=t['ops_short'], mark='gear', active='services.html',
         ld_extra=[{"@type": "Service", "name": op, "description": t['meta']['ops'], "serviceType": H['ops'][1], "provider": {"@id": ORG_ID}, "areaServed": {"@type": "Country", "name": "Sudan"}, "url": url(lang, 'operations.html')}])

    # ---------- مركز التدريب ----------
    up = '' if lang == 'ar' else '../'
    training = f'''<section class="band tc-intro"><div class="wrap tc-grid">
<div class="tc-logo"><img src="{cms.asset(SITE.get('training_logo') or '/assets/training-logo.png', up)}" alt="{e(t['tc_logo_alt'])}" width="720" height="429"><p class="tc-slogan">{e(t['tc_slogan'])}</p></div>
<div class="tc-text">
<h2>{t['tc_about_title']}</h2>
<p class="tc-lead">{e(t['tc_about'])}</p>
<p class="lead">{e(t['training_lead'])}</p>
<div class="acts" style="margin-top:24px"><a class="btn pri" href="{TRAINING_SITE}" target="_blank" rel="noopener">{t['training_site_btn']} ↗</a><a class="btn sec" href="contact.html">{t['programs_req']}</a>{trainer_btn(t)}</div>{trainer_dialog(t, lang)}
</div></div></section>
<section class="band soft"><div class="wrap">
<h2>{t['tc_modes_title']}</h2>
<div class="cards c3 modes">{''.join(f'<div class="card"><div class="ic">{icon(ic)}</div><h3>{e(a)}</h3><p>{e(b)}</p></div>' for ic, a, b in t['tc_modes'])}</div>
</div></section>
<section class="band" id="fields"><div class="wrap">
<h2>{fl}</h2><p class="alt">{fla}</p><p class="lead">{t['fields_lead']}</p>
{fields_cards(t, lang)}
</div></section>
<section class="band soft" id="tservices"><div class="wrap">
<h2>{t['tservices_title']}</h2><p class="hint" style="margin-top:10px">{t['ask_hint']}</p>
{ask_cards(t['tservices'], t['k_tserv'], t['integ_cta'], lang)}
</div></section>
<section class="band"><div class="wrap tc-cta">
<div class="panel g"><h3>{t['programs_title']}</h3><p style="color:var(--on2)">{t['programs_text']}</p>
<div class="acts" style="margin-top:18px"><a class="btn pri" href="{TRAINING_SITE}" target="_blank" rel="noopener">{t['programs_btn']} ↗</a><a class="btn sec" href="contact.html" style="color:var(--on)">{t['programs_req']}</a></div></div>
<div class="panel"><h3>{t['tc_staff_title']}</h3><p>{t['tc_staff_text']}</p>
<div class="acts" style="margin-top:18px"><a class="btn sec" href="join.html" style="color:var(--head)">{icon('upload')}{t['join_btn']}</a></div></div>
</div></section>'''
    page(lang, 'training.html', H['training_nav'][i], t['meta']['training'], training, h1=tr, alt=tra, intro=t['training_short'], mark='train', active='training.html',
         ld_extra=[{"@type": "EducationalOrganization", "name": H['training'][i], "url": TRAINING_SITE, "parentOrganization": {"@id": ORG_ID}, "sameAs": [TRAINING_SITE]}])

    # ---------- القطاعات والشراكات ----------
    x = X3[lang]
    wk = [s_ for s_ in VIS_BODY] + [s_ for s_ in VIS if slink(s_) == 'training.html']
    works = ''.join(f'<a class="wk" href="{slink(s_)}"><span class="wi">{icon(s_["icon"])}</span><div><h3>{e(s_["name"][i])}</h3><p>{e(s_["intro"][i])}</p></div><span class="wa">{arrow}</span></a>' for s_ in wk)
    sc, sca = hd('sectors', lang); pt, pta = hd('partners', lang)
    sect = ''.join(f'<li>{icon(ic)}<span>{e(n)}</span></li>' for ic, n in t['sectors'])
    parts = ''.join(f'<li>{e(n)}</li>' for n in t['partners'])
    sectors = f'''<section class="band"><div class="wrap">
<h2>{x['works_t']}</h2><p class="alt">{x['works_e']}</p>
<div class="wks">{works}</div>
</div></section>
<section class="band soft"><div class="wrap">
<h2>{sc}</h2><p class="alt">{sca}</p>
<ul class="hsect">{sect}</ul>
</div></section>
<section class="band" id="partnerships"><div class="wrap split">
<div><h2>{pt}</h2><p class="alt">{pta}</p><p class="lead">{e(t['sectors_intro'])}</p><p class="hmore"><a class="lnk" href="contact.html">{t['request']} {arrow}</a></p></div>
<div><ul class="ticks plist">{parts}</ul></div>
</div></section>'''
    page(lang, 'sectors.html', H['works_nav'][i], x['works_meta'], sectors, h1=H['works_nav'][i], alt=H['works_nav'][ALT[lang]], intro=x['works_l'], mark='mine', active='sectors.html')

    # ---------- المدونة ----------
    bl, bla = hd('blog', lang); sb, _ = hd('submit', lang)
    cats = sorted({p['cat'] for p in POSTS}, key=list(t['cats']).index)
    chips = f'<button type="button" class="chip on" data-f="all">{t["blog_all"]}</button>' + ''.join(f'<button type="button" class="chip" data-f="{c}">{t["cats"][c]}</button>' for c in t['cats'])
    sub_inner = (field(t['f_name'], '<input name="name" required autocomplete="name">', req=True)
      + field(t['s_email'], '<input name="email" type="email" dir="ltr" required autocomplete="email">', req=True)
      + field(t['s_aff'], '<input name="org" autocomplete="organization">')
      + field(t['f_phone'], '<input name="phone" type="tel" dir="ltr" autocomplete="tel">')
      + field(t['s_title'], '<input name="title" required>', full=True, req=True)
      + field(t['s_cat'], f'<select name="category">{opts(t["cats"].values())}</select>', full=True)
      + field(t['s_abstract'], '<textarea name="abstract" required></textarea>', full=True, req=True)
      + field(t['s_bio'], '<textarea name="bio" maxlength="400" rows="2"></textarea>', full=True)
      + field(t['s_links'], f'<textarea name="links" dir="ltr" maxlength="600" rows="2" placeholder="{e(t["s_links_ph"])}"></textarea>', full=True)
      + file_field(t['s_file'], 'article', '.pdf,.doc,.docx', 10, t, req=True)
      + f'<label class="full chk"><input type="checkbox" name="consent" value="yes" required><span>{t["s_consent"]}</span></label>')
    x = X3[lang]
    news_items = [(a_['title'][i], a_['link'], a_['tag'][i], a_['date']) for a_ in ACTS]
    news_html = ''.join(f'<li><a href="{e(l_)}"><span class="nt">{e(tg)}</span><b>{e(tt)}</b>{f"<time>{fdate(d_, lang)}</time>" if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d_) else ""}</a></li>' for tt, l_, tg, d_ in news_items)
    news_sec = (f'<section class="band"><div class="wrap"><h2>{x["news_t"]}</h2><p class="alt">{x["news_e"]}</p><ul class="nlist">{news_html}</ul></div></section>') if news_items else ''
    blog = f'''{news_sec}<section class="band"><div class="wrap">
<h2>{x['arts_t']}</h2><p class="alt">{x['arts_e']}</p>
<div class="filters" role="group" aria-label="{t['s_cat']}">{chips}</div>
<div class="cards c3 posts">{''.join(post_card(p, lang) for p in POSTS)}</div>
<p class="lead empty" hidden>{t['blog_empty']}</p>
</div></section>
<section class="band soft" id="submit"><div class="wrap split">
<div><h2>{sb}</h2><p class="lead">{t['sub_lead']}</p>{lis(t['sub_rules'], 'ticks')}</div>
<div>{up_form(t, lang, 'article', sub_inner, t['s_btn'])}{track_link(t)}</div>
</div></section>'''
    page(lang, 'blog.html', H['knowledge_nav'][i], t['meta']['blog'], blog, h1=H['knowledge_nav'][i], alt=H['knowledge_nav'][ALT[lang]], intro=t['blog_intro'], mark='pen', active='blog.html')

    for p in POSTS:
        up = '' if lang == 'ar' else '../'
        parts = [p['body'][i].replace('src="/assets/', f'src="{up}assets/')]
        cap = f'<figcaption>{e(p["img_cap"][i])}</figcaption>' if p['img_cap'][i] else ''
        fig = f'<figure><img src="{cms.asset(p["img"], up)}" alt="{e(p["img_alt"][i])}" loading="lazy">{cap}</figure>' if p['img'] else ''
        others = [q for q in POSTS if q is not p]
        body = f'''<section class="band"><div class="wrap art-wrap">
<article class="art">
<p class="meta"><span class="pc">{t['cats'][p['cat']]}</span> {t['by']} {e(p['author'][i])} · <time datetime="{p['date']}">{fdate(p['date'], lang)}</time> · {p['mins']} {t['min_read']}{views_badge(p['slug'], lang, count=True)}</p>
<p class="lede">{e(p['summary'][i])}</p>
{fig}{''.join(parts)}
{author_box(p, t, lang, up)}
<div class="share"><b>{t['share']}</b><a data-share="wa" href="https://wa.me/" target="_blank" rel="noopener">WhatsApp</a><a data-share="li" href="https://www.linkedin.com/" target="_blank" rel="noopener">LinkedIn</a><a data-share="x" href="https://x.com/" target="_blank" rel="noopener">X</a></div>
</article>
<aside class="side">
<div class="box cta"><h3>{sb}</h3><p>{t['sub_lead']}</p><a class="btn pri" href="blog.html#submit">{sb}</a></div>
<div class="box"><h3>{t['back_blog']}</h3><ul>{''.join(f'<li><a href="{q["slug"]}">{e(q["title"][i])}</a></li>' for q in others)}<li><a href="blog.html">{t['back_blog']} {arrow}</a></li></ul></div>
</aside></div></section>'''
        pimg = (SITE_URL + '/' + str(p['img']).lstrip('/')) if p.get('img') else None
        auth = ({"@type": "Organization", "@id": ORG_ID} if p.get('team') else {"@type": "Person", "name": p['author'][i]})
        art = [{"@type": "BlogPosting", "headline": p['title'][i][:110], "description": p['summary'][i], "inLanguage": lang,
                "datePublished": p['sort'] if len(p.get('sort') or '') > 10 else p['date'], "dateModified": p['sort'] if len(p.get('sort') or '') > 10 else p['date'],
                "author": auth, "publisher": {"@id": ORG_ID}, "mainEntityOfPage": url(lang, p['slug']),
                "image": pimg or SITE_URL + '/assets/og-image.jpg', "articleSection": t['cats'].get(p['cat'], p['cat']) if isinstance(t.get('cats'), dict) else p['cat'],
                "timeRequired": f"PT{p['mins']}M"}]
        page(lang, p['slug'], p['title'][i], p['summary'][i], body, h1=p['title'][i], alt=p['title'][ALT[lang]], intro=None, crumb=[('blog.html', H['blog_nav'][i])], mark='pen', active='blog.html',
             og={'type': 'article', 'image': pimg, 'published': p['date']}, ld_extra=art)

    # ---------- بنك الكوادر ----------
    jn, jna = hd('join', lang)
    specs = [r[0] for r in t['roles']] + [t['j_other']]
    j_inner = (field(t['f_name'], '<input name="name" required autocomplete="name">', req=True)
      + field(t['f_phone'], '<input name="phone" type="tel" dir="ltr" required autocomplete="tel">', req=True)
      + field(t['j_email'], '<input name="email" type="email" dir="ltr" required autocomplete="email">', req=True)
      + field(t['j_spec'], f'<select name="specialism" required><option value="">{t["j_pick"]}</option>' + ''.join(f'<optgroup label="{e(g[i])}">' + ''.join(f'<option>{e(x[i])}</option>' for x in items) + '</optgroup>' for g, items in SPECS) + f'<option>{e(t["j_other"])}</option></select>', req=True)
      + field(t['j_other_l'], '<input name="specialism_other">')
      + field(t['j_exp'], f'<select name="experience" required>{opts(t["exps"])}</select>', req=True)
      + field(t['j_qual'], f'<select name="qualification">{opts(t["quals"])}</select>')
      + field(t['j_city'], '<input name="city" autocomplete="address-level2">')
      + field(t['j_avail'], f'<select name="availability">{opts(t["avails"])}</select>')
      + file_field(t['j_cv'], 'cv', '.pdf,.doc,.docx', 5, t, req=True)
      + file_field(t['j_certs'], 'certs[]', '.pdf,.jpg,.jpeg,.png', 5, t, multiple=True)
      + field(t['j_notes'], '<textarea name="notes"></textarea>', full=True)
      + f'<label class="full chk"><input type="checkbox" name="consent" value="yes" required><span>{t["j_consent"]}</span></label>')
    join = f'''<section class="band"><div class="wrap">
<p class="lead" style="margin-top:0">{t['join_lead']}</p>
<ol class="steps4">{''.join(f'<li><span class="st">{k+1}</span><h3>{e(a)}</h3><p>{e(b)}</p></li>' for k, (a, b) in enumerate(t['join_steps']))}</ol>
</div></section>
<section class="band soft" id="apply"><div class="wrap">
{up_form(t, lang, 'cv', j_inner, t['j_btn'])}{track_link(t)}
</div></section>'''
    page(lang, 'join.html', f"{H['careers_nav'][i]} | {jn}", t['meta']['join'], join, h1=f"{H['careers_nav'][i]}: {jn}", alt=jna, intro=t['join_intro'], mark='upload', active='join.html')

    # ---------- تتبّع الطلب ----------
    tk, tka = hd('track', lang); up = '' if lang == 'ar' else '../'
    data = {'st_tr': t['st_tr'], 'st': t['st'], 'stages': t['stages'], 'kind': t['tr_kind'], 'wait': t['tr_wait'], 'offline': t['tr_offline'],
            'sent': t['tr_sent'], 'updated': t['tr_updated'], 'note': t['tr_note'], 'status': t['tr_status']}
    track = f'''<section class="band soft"><div class="wrap trk">
<form class="req trform" action="{up}api/track" method="post" novalidate>
<div class="ic">{icon('search')}</div>
<p class="full lead">{t['track_intro']}</p>
{field(t['tr_code'], '<input name="code" dir="ltr" required autocomplete="off" spellcheck="false" placeholder="RB-XXXXXX" maxlength="9" pattern="[Rr][Bb]-?[0-9A-Za-z]{{6}}">', req=True)}
{field(t['tr_email'], '<input name="email" type="email" dir="ltr" required autocomplete="email">', req=True)}
<p class="full hint">{t['tr_hint']}</p>
<button class="btn pri full" type="submit">{t['tr_btn']}</button><div class="out full" role="status" aria-live="polite"></div>
</form>
<div class="trres" hidden aria-live="polite"></div>
</div></section>
<script type="application/json" id="trData">{json.dumps(data, ensure_ascii=False)}</script>'''
    page(lang, 'track.html', tk, t['meta']['track'], track, h1=tk, alt=tka, intro=None, crumb=[('join.html', H['join'][i])], mark='search', active='operations.html', noindex=True)
    # سياسة الخصوصية
    pv = PRIVACY[lang]
    secs = ''.join(f'<section class="pvs"><h2>{e(h)}</h2>' + ''.join(f'<p>{e(x)}</p>' for x in ps) + '</section>' for h, ps in pv['sections'])
    privacy = f'''<section class="band"><div class="wrap pvw">
<p class="pvu">{pv['updated']}: {fdate(PRIVACY_UPDATED, lang)}</p>
{secs}
<div class="pvc"><h2>{pv['contact_h']}</h2><p>{icon('phone')}<a href="tel:+{PHONE_RAW}" dir="ltr">{e(PHONE)}</a></p><p>{icon('pin')}<span>{e(t['hq'])}</span></p><a class="btn pri" href="contact.html">{pv['contact_btn']}</a></div>
</div></section>'''
    page(lang, 'privacy.html', pv['title'], pv['meta'], privacy, h1=pv['title'], alt=pv['alt'], intro=pv['intro'], mark='shield', active=None)

    # ---------- تواصل معنا ----------
    ct, cta = hd('contact', lang)
    contact = f'<section class="band"><div class="wrap cgrid">{info(t, lang)}{form(t, lang)}</div></section>'
    page(lang, 'contact.html', ct, t['meta']['contact'], contact, h1=ct, alt=cta, intro=t['contact_lead'], mark='phone', active='contact.html')

def build_404():
    a, b = T['ar'], T['en']
    html = f'''<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{a['nf_title']} | {a['short']}</title>
<meta name="claude:search" content="Trilingual 404 page not found for the Al-Ruba Development mining services website, with links back to the Arabic and English home pages.">
<meta name="robots" content="noindex">
<link rel="icon" href="/assets/favicon-32.png" sizes="32x32" type="image/png">
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&family=Noto+Sans+SC:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css?v={ASSET_V}">
</head>
<body>
<main class="band nf"><div>
<img src="/assets/logo-h.png" alt="{a['logo_alt']}" width="685" height="120" style="margin:0 auto 24px;height:56px;width:auto">
<p class="code">404</p>
<h1 style="font-size:clamp(28px,4vw,40px);color:var(--head)">{a['nf_title']}</h1>
<p class="lead" style="margin-inline:auto">{a['nf_text']}</p>
<div class="acts"><a class="btn pri" href="/">{a['nf_home']}</a><a class="btn sec" href="/services.html">{H['services_nav'][0]}</a></div>
<div lang="en" dir="ltr" style="margin-top:40px">
<h2 style="font-size:24px">{b['nf_title']}</h2>
<p class="lead" style="margin-inline:auto">{b['nf_text']}</p>
<div class="acts"><a class="btn sec" href="/en/">{b['nf_home']}</a></div>
</div>
<div lang="zh" dir="ltr" style="margin-top:32px">
<h2 style="font-size:24px">{T['zh']['nf_title']}</h2>
<p class="lead" style="margin-inline:auto;text-align:center">{T['zh']['nf_text']}</p>
<div class="acts"><a class="btn sec" href="/zh/">{T['zh']['nf_home']}</a></div>
</div>
</div></main>
</body>
</html>
'''
    if CLEAN:
        html = clean_links(html)
    (OUT / '404.html').write_text(html, encoding='utf-8')

def build_seo():
    robots = 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin/\nDisallow: /content/\nDisallow: /build.py\nDisallow: /cms.py\nDisallow: /content.py\nDisallow: /content_zh.py\nDisallow: /README.md\n'
    if SITE_URL:
        robots += f'\nSitemap: {SITE_URL}/sitemap.xml\n'
        rows = []
        for f in PAGES:
            if f == 'track.html':
                continue                      # صفحة خدمية لا تُفهرس
            alts = ''.join(f'\n    <xhtml:link rel="alternate" hreflang="{l}" href="{url(l, f)}"/>' for l in LANGS)
            alts += f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{url("ar", f)}"/>'
            post = next((p for p in POSTS if p['slug'] == f), None)
            lm = (post['date'] if post and post.get('date') else BUILD_DATE)
            for l in LANGS:
                rows.append(f'  <url>\n    <loc>{url(l, f)}</loc>\n    <lastmod>{lm}</lastmod>{alts}\n  </url>')
        sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + '\n'.join(rows) + '\n</urlset>\n'
        (OUT / 'sitemap.xml').write_text(sm, encoding='utf-8')
        print('sitemap.xml written')
    else:
        print('SITE_URL is empty: sitemap.xml skipped (set it after buying the domain)')
    (OUT / 'robots.txt').write_text(robots, encoding='utf-8')

def clean_stale_posts():
    """حذف صفحات مقالات حُذفت من لوحة التحكم حتى لا تبقى منشورة"""
    keep = set(PAGES)   # المقالات والخدمات المخفية أو المحذوفة من اللوحة
    for d in (OUT, OUT / 'en', OUT / 'zh'):
        for f in [*d.glob('blog-*.html'), *d.glob('service-*.html')]:
            if f.name not in keep: f.unlink(); print('removed stale', f.relative_to(OUT))

def build_redirects():
    """_redirects: الصفحات القديمة المدموجة تُحوَّل إلى المحور الذي دُمجت فيه، إلا ما أُظهر من اللوحة"""
    lines = ['# يُولَّد تلقائيًا عند البناء من build.py (MERGED). الخدمة التي تُظهر من اللوحة لا تُحوَّل.']
    old = {'service-exploration-mining.html': 'service-ore-assessment.html', 'service-labs-data.html': 'service-metallurgical-lab.html'}
    for src, dst in list(MERGED.items()) + [(k, v) for k, v in old.items() if k not in MERGED and k not in UNMERGED]:
        if src in UNMERGED: continue
        for pre in ('', '/en', '/zh'):
            lines.append(f'{pre}/{src[:-5]} {pre}/{dst[:-5]} 301')
            lines.append(f'{pre}/{src} {pre}/{dst[:-5]} 301')
    (OUT / '_redirects').write_text('\n'.join(lines) + '\n', encoding='utf-8')

def build_admin_schema():
    """يحوّل admin/config.yml إلى admin/schema.json الذي تقرأه لوحة التحكم (إن توفرت مكتبة yaml)"""
    try:
        import yaml
    except ImportError:
        return
    src = OUT / 'admin' / 'config.yml'
    if not src.exists(): return
    c = yaml.safe_load(src.read_text(encoding='utf-8'))
    keep = ('name', 'label', 'widget', 'i18n', 'hint', 'default', 'required', 'options', 'multiple', 'fields', 'field',
            'value_type', 'min', 'max', 'summary', 'collapsed', 'label_singular')
    def clean(f):
        o = {k: f[k] for k in keep if k in f}
        if 'fields' in o: o['fields'] = [clean(x) for x in o['fields']]
        if 'field' in o: o['field'] = clean(o['field'])
        return o
    out = {'media': c.get('public_folder', '/assets/uploads'), 'repo': c['backend']['repo'], 'branch': c['backend'].get('branch', 'main'), 'files': {}, 'folders': {}}
    for col in c['collections']:
        if 'files' in col:
            for f in col['files']:
                out['files'][f['file']] = {'label': f.get('label'), 'i18n': bool(f.get('i18n') or (col.get('i18n') and f.get('i18n') is not False and col['name'] == 'texts')),
                                           'fields': [clean(x) for x in f['fields']]}
        else:
            out['folders'][col['folder']] = {'name': col['name'], 'label': col.get('label'), 'single': col.get('label_singular'),
                                             'i18n': bool(col.get('i18n')), 'fields': [clean(x) for x in col['fields']]}
    (OUT / 'admin' / 'schema.json').write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')

def build_admin_stats():
    """أرقام تظهر في الصفحة الرئيسية للوحة التحكم (admin/stats.json)"""
    import datetime
    vis = [x for x in VIS if x['slug'] not in cms.SPECIAL_SVC]
    st = {'services': len(vis), 'subs': sum(len(x.get('subs') or []) for x in vis),
          'projects': len(PROJECTS), 'consultants': len(CONSULTANTS), 'posts': len(POSTS),
          'pages': len(PAGES) * len(LANGS), 'built': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}
    (OUT / 'admin').mkdir(exist_ok=True)
    (OUT / 'admin' / 'stats.json').write_text(json.dumps(st, ensure_ascii=False), encoding='utf-8')

if __name__ == '__main__':
    clean_stale_posts()
    for lang in LANGS: build(lang)
    build_404(); build_seo(); build_redirects(); build_admin_schema(); build_admin_stats()
    print('built', len(PAGES) * len(LANGS), 'pages + 404')
