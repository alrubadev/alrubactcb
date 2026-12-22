-- المرحلة الثانية: الصلاحيات (RBAC)، سجل التدقيق، معالجة الطلبات، المقترحات والملاحظات، سجل البريد
-- شغّله مرة واحدة في Supabase ← SQL Editor ← New query ← Run (بعد ملف lms.sql)
-- آمن للتشغيل أكثر من مرة، وكل أوامره إضافية لا تحذف ولا تعدّل أي بيانات موجودة.

-- 1) فريق الإدارة ومستوياته: super (مدير الموقع)، supervisor (مشرف المحتوى والتدريب)، officer (موظف الطلبات والمتابعة)
--    حسابات ADMIN_EMAILS في Cloudflare تبقى «مدير موقع» دائماً ولا تحتاج إضافتها هنا.
create table if not exists public.ctcb_staff (
  email text primary key,
  name text,
  role text not null default 'officer' check (role in ('super','supervisor','officer')),
  perms jsonb not null default '{}'::jsonb,     -- استثناءات على صلاحيات المستوى: {"add":[...],"remove":[...]}
  active boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  last_login timestamptz
);

-- 2) سجل التدقيق: كل عملية إدارية مهمة (من، متى، ماذا، على أي عنصر)
create table if not exists public.ctcb_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  email text,
  role text,
  action text not null,
  target text,
  detail jsonb,
  ip text
);
create index if not exists ctcb_audit_at on public.ctcb_audit(at desc);

-- 3) معالجة الطلبات: سجل الإجراءات والردود، والمرفقات، وآخر تحديث
alter table public.ctcb_requests add column if not exists log jsonb not null default '[]'::jsonb;
alter table public.ctcb_requests add column if not exists files jsonb not null default '[]'::jsonb;
alter table public.ctcb_requests add column if not exists updated_at timestamptz;
alter table public.ctcb_requests add column if not exists meta jsonb;

-- 4) المقترحات والملاحظات من المتدربين والزوار
create table if not exists public.ctcb_feedback (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.ctcb_members(id) on delete set null,
  email text not null,
  name text,
  phone text,
  kind text not null default 'suggestion',
  subject text,
  body text not null,
  status text not null default 'new' check (status in ('new','review','done','closed')),
  reply text,
  replied_by text,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5) سجل البريد: نتيجة كل رسالة يرسلها الموقع، وأحداث التسليم من Resend (تسليم، ارتداد، بلاغ سبام)
create table if not exists public.ctcb_maillog (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  to_addr text,
  subject text,
  kind text,
  ok boolean,
  provider_id text,
  status text,
  error text,
  events jsonb not null default '[]'::jsonb
);
create index if not exists ctcb_maillog_at on public.ctcb_maillog(at desc);
create index if not exists ctcb_maillog_pid on public.ctcb_maillog(provider_id);

-- لا وصول مباشر للجداول من المتصفح: الموقع يتعامل معها عبر دوال Cloudflare بمفتاح الخدمة فقط بعد التحقق من الصلاحية
alter table public.ctcb_staff    enable row level security;
alter table public.ctcb_audit    enable row level security;
alter table public.ctcb_feedback enable row level security;
alter table public.ctcb_maillog  enable row level security;
grant all on public.ctcb_staff    to service_role;
grant all on public.ctcb_audit    to service_role;
grant all on public.ctcb_feedback to service_role;
grant all on public.ctcb_maillog  to service_role;
