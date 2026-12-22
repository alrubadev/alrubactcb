-- بوابة المدربين: حساب منفصل لكل مدرب، وكل تعديل يرسله يمر باعتماد إدارة الموقع
-- شغّله مرة واحدة في Supabase ← SQL Editor ← New query ← Run. آمن للتشغيل أكثر من مرة ولا يمس البيانات الموجودة.

-- 1) حسابات المدربين: يربط بريد الدخول بملف المدرب (اسم الرابط) ولا يظهر البريد للزوار
create table if not exists public.ctcb_trainer_accounts (
  slug text primary key,
  email text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  invited_at timestamptz,
  last_login timestamptz,
  code_hash text,
  code_exp timestamptz,
  code_tries int not null default 0,
  code_sent_at timestamptz,
  agreed jsonb not null default '{}'::jsonb,
  avail jsonb
);

-- 2) التعديلات والطلبات التي يرسلها المدرب وتنتظر الاعتماد
create table if not exists public.ctcb_trainer_edits (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  kind text not null check (kind in ('profile','program','avail','proposal')),
  target text not null default '',
  data jsonb not null,
  prev jsonb,
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);
create index if not exists ctcb_trainer_edits_slug on public.ctcb_trainer_edits(slug, status);

-- 3) الرسائل بين المدرب وإدارة الموقع
create table if not exists public.ctcb_trainer_msgs (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  sender text not null check (sender in ('trainer','admin')),
  body text not null,
  by_email text,
  created_at timestamptz not null default now(),
  read_admin boolean not null default false,
  read_trainer boolean not null default false
);
create index if not exists ctcb_trainer_msgs_slug on public.ctcb_trainer_msgs(slug, created_at);

alter table public.ctcb_trainer_accounts enable row level security;
alter table public.ctcb_trainer_edits    enable row level security;
alter table public.ctcb_trainer_msgs     enable row level security;
grant all on public.ctcb_trainer_accounts to service_role;
grant all on public.ctcb_trainer_edits    to service_role;
grant all on public.ctcb_trainer_msgs     to service_role;
