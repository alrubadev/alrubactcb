-- بريد المتدرب ووقت إرسال الكود بجانب كل كود دخول — Supabase ← SQL Editor ← Run (مرة واحدة)
alter table ctcb_course_codes add column if not exists email text;
alter table ctcb_course_codes add column if not exists sent_at timestamptz;
