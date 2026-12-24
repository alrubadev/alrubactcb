-- البوابة التعليمية لطلاب كلية العلوم الهندسية (LMS)
-- شغّل هذا الملف مرة واحدة في Supabase ← SQL Editor ← New query ← Run
-- آمن للتشغيل أكثر من مرة، ولا يمس أي جدول آخر من جداول الموقع

-- 1) الطلاب والطالبات
create table if not exists public.ctcb_edu_students (
  id uuid primary key default gen_random_uuid(),
  uno text not null unique,              -- الرقم الجامعي
  name text not null,                    -- الاسم الرباعي
  phone text, wa text, email text,
  year text, major text, dept text,      -- الفرقة والتخصص والقسم
  branch text not null default 'm' check (branch in ('m','f')),  -- m طلاب، f طالبات
  active boolean not null default false, -- لا يدخل الطالب إلا بعد تفعيل حسابه
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  last_login timestamptz
);
create index if not exists ctcb_edu_students_f on public.ctcb_edu_students (branch, year, dept, major);

-- 2) رموز التحقق المؤقتة
create table if not exists public.ctcb_edu_otp (
  uno text primary key,
  code text not null,
  exp timestamptz not null,
  tries int not null default 0,
  sent_at timestamptz not null default now()
);

-- 3) المقررات (المحاضرات محفوظة داخل المقرر بترتيبها)
create table if not exists public.ctcb_edu_courses (
  id uuid primary key default gen_random_uuid(),
  code text, name text not null, descr text,
  dept text, major text, year text, term text, teacher text,
  branch text not null default 'all',
  enroll_code text, code_on boolean not null default false,
  published boolean not null default true,
  lectures jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 4) تسجيل الطلاب في المقررات
create table if not exists public.ctcb_edu_enroll (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.ctcb_edu_courses(id) on delete cascade,
  student_id uuid not null references public.ctcb_edu_students(id) on delete cascade,
  via text, created_at timestamptz not null default now(),
  unique (course_id, student_id)
);

-- 5) الاختبارات ومحاولات الطلاب
create table if not exists public.ctcb_edu_exams (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.ctcb_edu_courses(id) on delete cascade,
  lecture_id text, title text not null,
  cfg jsonb not null default '{}'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.ctcb_edu_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.ctcb_edu_exams(id) on delete cascade,
  student_id uuid not null references public.ctcb_edu_students(id) on delete cascade,
  n int not null default 1,
  started_at timestamptz not null default now(),
  deadline timestamptz, submitted_at timestamptz,
  qorder jsonb not null default '[]'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  manual jsonb not null default '{}'::jsonb,
  auto numeric, score numeric,
  status text not null default 'open',   -- open / pending (ينتظر تصحيحاً يدوياً) / graded
  created_at timestamptz not null default now()
);
create index if not exists ctcb_edu_attempts_s on public.ctcb_edu_attempts (student_id, exam_id);

-- 6) الحضور والتقدّم في كل محاضرة
create table if not exists public.ctcb_edu_att (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.ctcb_edu_courses(id) on delete cascade,
  lecture_id text not null,
  student_id uuid not null references public.ctcb_edu_students(id) on delete cascade,
  status text not null default 'i',      -- p حاضر، i لم يستكمل، a غائب (يدوي)
  prog jsonb not null default '{}'::jsonb,
  at timestamptz, by text,
  created_at timestamptz not null default now(),
  unique (course_id, lecture_id, student_id)
);

-- 7) الواجبات المسلّمة
create table if not exists public.ctcb_edu_subs (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.ctcb_edu_courses(id) on delete cascade,
  lecture_id text not null,
  student_id uuid not null references public.ctcb_edu_students(id) on delete cascade,
  body text, file text, mark numeric, fb text,
  created_at timestamptz not null default now(),
  unique (course_id, lecture_id, student_id)
);

-- 8) الدرجة النهائية واعتمادها
create table if not exists public.ctcb_edu_marks (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.ctcb_edu_courses(id) on delete cascade,
  student_id uuid not null references public.ctcb_edu_students(id) on delete cascade,
  final numeric, approved boolean not null default false, note text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (course_id, student_id)
);

-- 9) شهادات الإنجاز (ويُضاف لكل شهادة سجل في ctcb_certs ليُتحقق منها من صفحة التحقق في الموقع)
create table if not exists public.ctcb_edu_certs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  student_id uuid not null references public.ctcb_edu_students(id) on delete cascade,
  course_id uuid references public.ctcb_edu_courses(id) on delete set null,
  title text not null, issuer text, issued date not null default current_date,
  created_at timestamptz not null default now()
);

-- 10) الإشعارات
create table if not exists public.ctcb_edu_notifs (
  id uuid primary key default gen_random_uuid(),
  target jsonb not null default '{"all":true}'::jsonb,
  title text not null, body text, by text,
  created_at timestamptz not null default now()
);

-- الحماية: لا يصل أحد لهذه الجداول إلا الخادم بمفتاح الخدمة
do $$ declare t text; begin
  foreach t in array array['ctcb_edu_students','ctcb_edu_otp','ctcb_edu_courses','ctcb_edu_enroll','ctcb_edu_exams','ctcb_edu_attempts','ctcb_edu_att','ctcb_edu_subs','ctcb_edu_marks','ctcb_edu_certs','ctcb_edu_notifs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- مخزن الملفات الخاص (المستخدم للكتب) يُستخدم أيضاً لملفات المحاضرات والواجبات تحت edu/
insert into storage.buckets (id, name, public) values ('ctcb-lib', 'ctcb-lib', false) on conflict (id) do nothing;
