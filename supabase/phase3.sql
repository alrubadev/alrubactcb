-- المرحلة الثالثة: المكتبة الإلكترونية (الملفات المحمية والطلبات والمدفوعات) والمسابقة الشهرية
-- شغّله مرة واحدة في Supabase ← SQL Editor ← New query ← Run (بعد phase2.sql)
-- آمن للتشغيل أكثر من مرة، وكل أوامره إضافية لا تمس البيانات الموجودة.

-- 1) مخزن خاص (غير عام) لملفات الكتب: لا تُفتح إلا برابط مؤقت يصدره الموقع بعد التحقق من حق القراءة أو الشراء
insert into storage.buckets (id, name, public)
values ('ctcb-lib', 'ctcb-lib', false)
on conflict (id) do nothing;

-- 2) الطلبات والمدفوعات (شراء الكتب بالتحويل البنكي مع اعتماد الإدارة، ويمكن ربط بوابة دفع لاحقاً بنفس الجدول)
create table if not exists public.ctcb_orders (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.ctcb_members(id) on delete set null,
  email text not null,
  name text,
  item_type text not null default 'book',
  item_id text not null,
  title text,
  amount numeric(12,2) not null default 0,
  currency text not null default 'USD',
  method text not null default 'bank',
  status text not null default 'pending' check (status in ('pending','paid','rejected','refunded','cancelled')),
  receipt text,
  ref text,
  note text,
  log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  updated_at timestamptz
);
create index if not exists ctcb_orders_email on public.ctcb_orders(email);
create index if not exists ctcb_orders_item on public.ctcb_orders(item_type, item_id);

-- 3) المسابقات الشهرية (الأسئلة وإجاباتها الصحيحة هنا فقط ولا تُرسل للزوار)
create table if not exists public.ctcb_contests (
  id text primary key,
  title jsonb not null default '[]'::jsonb,
  intro jsonb,
  rules jsonb,
  prize jsonb,
  img text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  announce_at timestamptz not null,
  questions jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','published')),
  winners jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

-- 4) مشاركات المسابقة: مشاركة واحدة لكل حساب في كل مسابقة
create table if not exists public.ctcb_contest_entries (
  id uuid primary key default gen_random_uuid(),
  contest_id text not null references public.ctcb_contests(id) on delete cascade,
  member_id uuid references public.ctcb_members(id) on delete set null,
  email text not null,
  name text,
  answers jsonb,
  score numeric(8,2),
  total numeric(8,2),
  manual jsonb,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  duration_ms bigint,
  flagged boolean not null default false,
  unique (contest_id, email)
);

alter table public.ctcb_orders           enable row level security;
alter table public.ctcb_contests         enable row level security;
alter table public.ctcb_contest_entries  enable row level security;
grant all on public.ctcb_orders          to service_role;
grant all on public.ctcb_contests        to service_role;
grant all on public.ctcb_contest_entries to service_role;
