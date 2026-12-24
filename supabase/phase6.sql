-- تقييم المقالات والتعليق عليها ضمن جدول التقييمات الحالي (تشغيل مرة واحدة)
alter table public.ctcb_ratings drop constraint if exists ctcb_ratings_kind_check;
alter table public.ctcb_ratings add constraint ctcb_ratings_kind_check check (kind in ('course','trainer','book','post'));
