-- جداول موقع مركز الربى. شغّل هذا الملف مرة واحدة في Supabase: SQL Editor ← New query ← Run

create table if not exists public.ctcb_reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  program text,
  stars int not null check (stars between 1 and 5),
  text text not null check (char_length(text) between 10 and 800),
  lang text default 'ar',
  status text not null default 'pending' check (status in ('pending','approved')),
  created_at timestamptz not null default now()
);

create table if not exists public.ctcb_requests (
  id uuid primary key default gen_random_uuid(),
  kind text,
  name text not null,
  phone text,
  email text,
  message text,
  created_at timestamptz not null default now()
);

-- لا وصول عام مباشر: الموقع يتعامل مع الجداول عبر دوال Cloudflare بمفتاح الخدمة فقط
alter table public.ctcb_reviews  enable row level security;
alter table public.ctcb_requests enable row level security;

-- منح الصلاحيات لمفتاح الخدمة
grant all on public.ctcb_reviews  to service_role;
grant all on public.ctcb_requests to service_role;
