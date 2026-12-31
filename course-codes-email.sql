-- أكواد دخول الكورسات المسجلة: بريد المتدرب، ووقت إرسال الكود، وقفل الكود — Supabase ← SQL Editor ← Run (مرة واحدة، وآمن إن شُغّل مرتين)
alter table ctcb_course_codes add column if not exists email text;
alter table ctcb_course_codes add column if not exists sent_at timestamptz;
alter table ctcb_course_codes add column if not exists locked boolean not null default false;
