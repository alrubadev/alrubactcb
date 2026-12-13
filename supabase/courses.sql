-- الكورسات المسجلة وأكواد الدخول (شغّله مرة واحدة في Supabase ← SQL Editor). لا يمس جداول الشركة.

create table if not exists public.ctcb_courses (
  id text primary key,
  info jsonb not null default '{}'::jsonb,      -- العنوان والوصف والصورة والمدرب (عام)
  lessons jsonb not null default '[]'::jsonb,   -- روابط الدروس والملفات (لا تُعرض إلا بكود صحيح)
  published boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ctcb_course_codes (
  code text primary key,
  course_id text not null references public.ctcb_courses(id) on delete cascade,
  name text,
  note text,
  uses int not null default 0,
  last_used timestamptz,
  created_at timestamptz not null default now()
);

alter table public.ctcb_courses      enable row level security;
alter table public.ctcb_course_codes enable row level security;

grant all on public.ctcb_courses      to service_role;
grant all on public.ctcb_course_codes to service_role;
