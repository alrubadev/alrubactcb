-- منظومة التعلّم (المرحلة الأولى): التسجيل في الكورسات بالحساب، تقدّم المتدرب، الاختبارات، تقييم الدورات والمدربين
-- شغّله مرة واحدة في Supabase ← SQL Editor ← New query ← Run
-- آمن للتشغيل أكثر من مرة: كل الأوامر إضافية (if not exists)، ولا يحذف أو يعدّل أي بيانات موجودة.
-- يتطلب أن تكون الملفات السابقة قد شُغّلت: schema.sql و admin.sql و members.sql و courses.sql

-- 1) إعدادات الاختبارات وبنك أسئلة الاختبار النهائي لكل كورس (لا تُعرض للزوار)
alter table public.ctcb_courses add column if not exists exam jsonb not null default '{}'::jsonb;

-- 2) تسجيل الأعضاء في الكورسات المسجلة وتقدّمهم ونتائج اختباراتهم
create table if not exists public.ctcb_enrollments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.ctcb_members(id) on delete set null,
  email text not null,
  name text,
  course_id text not null references public.ctcb_courses(id) on delete cascade,
  code text,
  progress jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active','completed')),
  completed_at timestamptz,
  cert_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (email, course_id)
);
create index if not exists ctcb_enrollments_course on public.ctcb_enrollments(course_id);

-- 3) تقييمات الدورات والمدربين من المتدربين المسجلين (تقييم واحد لكل حساب لكل دورة أو مدرب)
create table if not exists public.ctcb_ratings (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.ctcb_members(id) on delete set null,
  email text not null,
  name text,
  kind text not null check (kind in ('course','trainer')),
  target text not null,
  title text,
  ctx text,
  stars int not null check (stars between 1 and 5),
  comment text,
  status text not null default 'visible' check (status in ('visible','hidden')),
  created_at timestamptz not null default now(),
  unique (email, kind, target)
);

-- 4) بيانات منظّمة لطلبات التسجيل (رقم البرنامج المختار) لربط الحجز بالدورة ومدربها
alter table public.ctcb_requests add column if not exists meta jsonb;

alter table public.ctcb_enrollments enable row level security;
alter table public.ctcb_ratings     enable row level security;
grant all on public.ctcb_enrollments to service_role;
grant all on public.ctcb_ratings     to service_role;
