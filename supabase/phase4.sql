-- التحسينات بعد المرحلة الثالثة: الحماية من الطلبات المتكررة، الإحصاءات، سجل الأخطاء، تنبيهات المنح،
-- تقييم الكتب، كوبونات الخصم، والنسخ الاحتياطي التلقائي
-- شغّله مرة واحدة في Supabase ← SQL Editor ← New query ← Run (بعد phase3.sql). آمن للتشغيل أكثر من مرة ولا يمس البيانات الموجودة.

-- 1) مخزن خاص للنسخ الاحتياطية التلقائية
insert into storage.buckets (id, name, public)
values ('ctcb-backup', 'ctcb-backup', false)
on conflict (id) do nothing;

-- 2) عدّاد الطلبات المتكررة (لا يحفظ عنوان الجهاز نفسه، بل بصمة مشفرة منه، وتُحذف بعد يومين)
create table if not exists public.ctcb_hits (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now()
);
create index if not exists ctcb_hits_key_at on public.ctcb_hits(key, at);

-- 3) الإحصاءات اليومية المجمّعة (بدون أي بيانات شخصية)
create table if not exists public.ctcb_stats (
  day date not null,
  key text not null,
  n integer not null default 0,
  primary key (day, key)
);
create or replace function public.ctcb_bump(d date, keys text[])
returns void language sql security definer set search_path = public as $$
  insert into public.ctcb_stats(day, key, n)
  select d, k, 1 from unnest(keys) as k
  on conflict (day, key) do update set n = public.ctcb_stats.n + 1;
$$;
revoke all on function public.ctcb_bump(date, text[]) from public, anon, authenticated;
grant execute on function public.ctcb_bump(date, text[]) to service_role;

-- 4) سجل أخطاء الموقع
create table if not exists public.ctcb_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  src text,
  path text,
  method text,
  status int,
  msg text,
  ua text
);
create index if not exists ctcb_errors_at on public.ctcb_errors(at desc);

-- 5) تنبيهات المنح: العضو يطلب تذكيره قبل إغلاق منحة
create table if not exists public.ctcb_watch (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.ctcb_members(id) on delete cascade,
  email text not null,
  kind text not null default 'sch',
  target text not null,
  title text,
  deadline date,
  notified boolean not null default false,
  created_at timestamptz not null default now(),
  unique (email, kind, target)
);

-- 6) تقييم الكتب ضمن جدول التقييمات الحالي
alter table public.ctcb_ratings drop constraint if exists ctcb_ratings_kind_check;
alter table public.ctcb_ratings add constraint ctcb_ratings_kind_check check (kind in ('course','trainer','book'));

-- 7) كوبونات الخصم في طلبات الشراء
alter table public.ctcb_orders add column if not exists coupon text;
alter table public.ctcb_orders add column if not exists discount numeric(12,2) not null default 0;
alter table public.ctcb_orders add column if not exists list_price numeric(12,2);

alter table public.ctcb_hits   enable row level security;
alter table public.ctcb_stats  enable row level security;
alter table public.ctcb_errors enable row level security;
alter table public.ctcb_watch  enable row level security;
grant all on public.ctcb_hits   to service_role;
grant all on public.ctcb_stats  to service_role;
grant all on public.ctcb_errors to service_role;
grant all on public.ctcb_watch  to service_role;
