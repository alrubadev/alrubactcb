-- حسابات زوار موقع مركز الربى + ربط الشهادات بالبريد + سجل النشرات
-- شغّله مرة واحدة في Supabase ← SQL Editor ← Run. لا يمسّ جداول موقع الشركة (كل الجداول تبدأ بـ ctcb_)

create table if not exists public.ctcb_members (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  cc text,
  phone text,
  subscribed boolean not null default true,
  verified boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  code_hash text,
  code_exp timestamptz,
  code_tries int not null default 0,
  code_sent_at timestamptz,
  last_login timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ctcb_newsletters (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  body text,
  sent int not null default 0,
  created_at timestamptz not null default now()
);

-- بريد المتدرب في الشهادة: تظهر الشهادة في حسابه إن طابق بريده
alter table public.ctcb_certs add column if not exists email text;
alter table public.ctcb_certs add column if not exists file text;

alter table public.ctcb_members     enable row level security;
alter table public.ctcb_newsletters enable row level security;
grant all on public.ctcb_members     to service_role;
grant all on public.ctcb_newsletters to service_role;
