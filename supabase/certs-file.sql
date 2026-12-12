-- شهادات المركز: إضافة ملف الشهادة (شغّله مرة واحدة)
alter table public.ctcb_certs add column if not exists file text;
