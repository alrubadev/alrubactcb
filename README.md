# موقع مركز الربى للتدريب وبناء القدرات

موقع ثابت (HTML) يُنشر على **Cloudflare Pages** من مستودع **GitHub**. تتولّى دوال Cloudflare النماذج، وتحفظ البيانات في **Supabase**، وترسل البريد عبر **Resend**.

```
GitHub (الكود) → Cloudflare Pages (الاستضافة + الدومين + الدوال /api)
                     ├─ Supabase  (التقييمات والطلبات)
                     └─ Resend    (إرسال البريد إلى info@alrubactcb.com)
```

## محتويات المستودع

| المسار | الوظيفة |
|---|---|
| `index.html` | الموقع كاملاً |
| `assets/` `data/` `blog/` | الصور والبيانات والمدونة |
| `functions/api/send.js` | طلبات التسجيل وحجز المستشار المهني |
| `functions/api/reviews.js` | عرض التقييمات المعتمدة واستقبال الجديدة |
| `functions/api/reviews/moderate.js` | اعتماد التقييم أو حذفه من رابط البريد |
| `supabase/schema.sql` | إنشاء الجداول في Supabase |
| `_headers` | إعدادات الأمان والتخزين المؤقت |

---

## خطوات النشر (مرة واحدة)، بنفس طريقة موقع الشركة alrubadev.com

> الترتيب مهم: لا تغيّر الـ Nameservers في هوستنغر إلا بعد أن يعمل الموقع الجديد على رابط `pages.dev`، حتى لا يتوقف موقع المركز الحالي.

### 1) GitHub: حساب alrubadev
1. اضغط **New repository**، وسمّه `alrubactcb`، واختر **Private**، ثم **Create repository**.
2. من **Add file** ← **Upload files**، ارفع مجلد `assets` وحده أولاً، ثم اضغط **Commit changes**.
3. من **Add file** ← **Upload files** مرة ثانية، ارفع بقية المحتويات، ثم اضغط **Commit changes**:
   - المجلدات: `data` و`blog` و`functions` و`supabase`
   - الملفات: `index.html` و`_headers` و`README.md` و`.gitignore`

   السبب أن GitHub يقبل 100 ملف في الرفعة الواحدة.

### 2) Cloudflare Pages: مشروع جديد منفصل عن alrubadev
1. افتح **Workers & Pages** ← **Create** ← **Pages** ← **Connect to Git**، واختر المستودع `alrubactcb`.
2. اضبط الإعدادات:
   - **Framework preset:** None
   - **Build command:** اتركه فارغاً
   - **Build output directory:** `/`
3. اضغط **Save and Deploy**.
4. افتح الرابط `alrubactcb.pages.dev` وراجع الموقع كاملاً. النماذج لن تعمل بعد.

### 3) Supabase
- يمكن استخدام مشروع جديد للمركز، أو مشروع الشركة نفسه، فأسماء الجداول تبدأ بـ `ctcb_` ولن تتعارض مع جداول الشركة.
- افتح **SQL Editor** ← **New query**، والصق محتوى `supabase/schema.sql`، ثم اضغط **Run**.
- انسخ **Project URL** و**service_role key** من **Project Settings** ← **API**.

### 4) المتغيرات السرية في Cloudflare
من مشروع Pages افتح **Settings** ← **Variables and Secrets** ← **Production**، وأضف المتغيرات التالية، كلها من نوع **Secret**:

| الاسم | القيمة |
|---|---|
| `RESEND_API_KEY` | مفتاح Resend، ويمكن استخدام نفس مفتاح الشركة إن كانت صلاحيته لكل الدومينات |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
| `ADMIN_KEY` | كلمة سرية طويلة من اختيارك، تُستخدم في روابط اعتماد التقييمات |
| `MAIL_TO` | `info@alrubactcb.com` |
| `MAIL_FROM` | `موقع مركز الربى <noreply@alrubactcb.com>` |

ثم افتح **Deployments** ← **Retry deployment**.

### 5) نقل الدومين إلى Cloudflare
1. افتح **Add a domain** ← `alrubactcb.com` ← **Free**.
2. **قبل تغيير الـ Nameservers:** قارن سجلات DNS التي استوردها Cloudflare بما في hPanel ← **DNS / Nameservers**، وتأكد خصوصاً من سجلات بريد info@alrubactcb.com:
   - **MX**
   - **TXT** للـ SPF، ويبدأ بـ `v=spf1`
   - سجلات **DKIM** و**DMARC** إن وُجدت

   إن نقص سجل منها يتوقف البريد.
3. في Hostinger افتح **Domains** ← **alrubactcb.com** ← **Nameservers**، وضع العنوانين اللذين يعطيك إياهما Cloudflare.
4. انتظر حتى يصبح الدومين **Active** في Cloudflare.

### 6) ربط الدومين بالموقع، وتفعيل Resend
1. في مشروع Pages افتح **Custom domains**، وأضف `alrubactcb.com` و`www.alrubactcb.com`.
2. في Resend افتح **Domains** ← **Add Domain** ← `alrubactcb.com` ← **Auto configure**، كما فعلت مع موقع الشركة.

### 7) التجربة
افتح https://alrubactcb.com في نافذة خفية، وجرّب الأربعة التالية:
1. أرسل **طلب تسجيل**، وتأكد من وصوله إلى info@alrubactcb.com.
2. احجز **جلسة مستشار مهني**.
3. أرسل **تقييماً**، ثم اضغط رابط **اعتماد** في البريد، وتأكد من ظهوره في «آراء المتدربين».
4. أرسل رسالة عادية إلى info@alrubactcb.com من بريد خارجي، للتأكد من أن البريد ما زال يعمل بعد نقل الدومين.

## التحديثات اليومية
- أي تعديل يُرفع إلى GitHub، بتحرير الملف من موقع GitHub أو برفع نسخة جديدة منه، فينشره Cloudflare تلقائياً خلال دقيقة تقريباً.
- **البرامج المنفذة:** `data/delivered.js`
- **التقييمات والطلبات:** تظهر في Supabase ← **Table Editor**، في الجدولين `ctcb_reviews` و`ctcb_requests`.

## ملاحظات أمان
- لا تضع مفاتيح Resend أو Supabase داخل أي ملف في GitHub، بل في متغيرات Cloudflare فقط.
- الجداول محمية (RLS)، ولا يصل إليها إلا الدوال عبر مفتاح الخدمة.
- ملفات `send.php` و`reviews.php` خاصة باستضافة هوستنغر فقط، ولا تُرفع إلى GitHub.

---

## لوحة التحكم: https://alrubactcb.com/admin

### التفعيل (مرة واحدة)
1. **Supabase** ← مشروع alrubadev ← **SQL Editor** ← **New query**: الصق محتوى `supabase/admin.sql` ثم **Run**.
2. **Supabase** ← **Authentication** ← **Users** ← **Add user** ← **Create new user**:
   بريدك وكلمة مرور قوية، مع تفعيل **Auto Confirm User**.
3. **Supabase** ← ⚙️ **Project Settings** ← **API Keys**: انسخ **Publishable key** (يبدأ بـ `sb_publishable_`)؛ هذا مفتاح عام غير سري.
4. **Cloudflare** ← مشروع alrubactcb ← **Settings** ← **Variables and Secrets** ← أضف:
   - `SUPABASE_PUBLISHABLE_KEY` (Text) = المفتاح العام من الخطوة 3
   - `ADMIN_EMAILS` (Text) = بريدك نفسه من الخطوة 2 (ولأكثر من شخص: افصل بفاصلة)
   ثم **Deployments** ← **Retry deployment**.

### ما يمكن إدارته
الطلبات والحجوزات (مع تنزيل Excel)، التقييمات، الدورات القادمة، شريط الأخبار، البرامج المنفذة (مع رفع الصور)،
الشهادات (مع استيراد مجموعة من Excel)، البرامج التدريبية، المدربون، المدونة، الخدمات، والإعدادات العامة.
أي حفظ يظهر على الموقع خلال دقيقة تقريباً، دون رفع ملفات إلى GitHub.

### الأمان
- لا يدخل إلى اللوحة إلا بريد مذكور في `ADMIN_EMAILS` وله حساب في Supabase.
- لتغيير كلمة المرور: Supabase ← Authentication ← Users ← (المستخدم) ← Send password recovery، أو احذف المستخدم وأنشئه من جديد.
- الصور المرفوعة تُحفظ في Supabase Storage (المخزن ctcb).

### الشهادات: الملف والرابط ورمز QR
- شغّل مرة واحدة في Supabase ← SQL Editor: `supabase/certs-file.sql`.
- لكل شهادة: ارفع ملفها (PDF أو صورة) من اللوحة ← الشهادات ← تعديل ← «رفع ملف».
- رابط كل شهادة: `https://alrubactcb.com/c/رقم-الشهادة` يفتح صفحة التحقق بالنتيجة وزر «عرض الشهادة وتحميلها».
- زر «رمز QR» في اللوحة يولّد رمزاً لهذا الرابط لطباعته على الشهادة.

## الكورسات المسجلة وأكواد الدخول
1. شغّل `supabase/courses.sql` مرة واحدة في Supabase ← SQL Editor.
2. من لوحة التحكم ← «الكورسات المسجلة» ← «+ كورس»: العنوان، المدرب، البرنامج المرتبط، والدروس.
   - الفيديو: يُفضّل رابط يوتيوب «غير مُدرج» (Unlisted) أو فيميو أو جوجل درايف. رفع MP4 مباشرة حتى 50 ميجابايت للملف (مساحة Supabase المجانية 1 جيجابايت).
   - الملفات: ارفع PDF.
3. «أكواد الدخول»: اكتب أسماء المتدربين (اسم في كل سطر) فيُنشأ كود لكل واحد، ثم انسخها أو نزّلها CSV.
4. رابط الكورس: `https://alrubactcb.com/#course-اسم-الرابط`، ويظهر أيضاً في قسم الكورسات بالصفحة الرئيسية وفي صفحة المدرب.
   روابط الدروس لا تُرسل للمتصفح إلا بعد إدخال كود صحيح. حذف الكود يمنع صاحبه من الدخول.

## حكمة الأسبوع
لوحة التحكم ← «حكمة الأسبوع» لإضافة الحكم وتعديلها. تتبدل تلقائياً كل أسبوع، ويمكن تثبيت حكمة أو إخفاء المخطوطة من «الإعدادات العامة».

## روابط خارجية
كل رابط لموقع آخر (فيسبوك، لينكدإن، واتساب…) يفتح في نافذة جديدة تلقائياً.
