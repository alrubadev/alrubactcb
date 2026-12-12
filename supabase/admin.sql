-- لوحة تحكم موقع مركز الربى: شغّل هذا الملف مرة واحدة في Supabase ← SQL Editor ← New query ← Run
-- (لا يمس جداول موقع الشركة)

-- 1) محتوى الموقع القابل للتعديل من اللوحة (البرامج، المدربون، الدورات، الأخبار، ...)
create table if not exists public.ctcb_content (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2) سجلات الشهادات للتحقق من الموقع
create table if not exists public.ctcb_certs (
  code text primary key,
  name text not null,
  program text,
  duration text,
  issued date,
  note text,
  created_at timestamptz not null default now()
);

-- 3) حالة الطلبات (جديد / تمت المتابعة)
alter table public.ctcb_requests add column if not exists status text not null default 'new';

alter table public.ctcb_content enable row level security;
alter table public.ctcb_certs   enable row level security;

grant all on public.ctcb_content to service_role;
grant all on public.ctcb_certs   to service_role;

-- 4) مخزن الصور العام للموقع
insert into storage.buckets (id, name, public)
values ('ctcb', 'ctcb', true)
on conflict (id) do nothing;

-- 5) ملف الشهادة (PDF أو صورة) لكل شهادة
alter table public.ctcb_certs add column if not exists file text;
