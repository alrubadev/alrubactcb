// البرامج التي نفذها المركز – تظهر في شريط «برامج نفذناها» بالصفحة الرئيسية
// أضف برنامجاً بنسخ السطر النموذجي وتعديله. يختفي الشريط تلقائياً إذا كانت القائمة فارغة.
//
// p     : رقم البرنامج من قائمة البرامج (اختياري) – يأخذ اسمه وصورته تلقائياً
// t     : عنوان البرنامج إن لم يكن في القائمة ['عربي','English']
// date  : الشهر والسنة بالشكل 'YYYY-MM'
// place : المكان ['عربي','English']
// client: الجهة المستفيدة إن وُجدت ['عربي','English']
// n     : عدد المتدربين (رقم)
// id    : اسم قصير بالإنجليزية للرابط، مثل 'cil-jeddah-2025' (اختياري)
// img   : الصورة الرئيسية من التنفيذ داخل assets/delivered/ (اختياري)
// photos: صور إضافية تظهر في صفحة الخبر ['assets/delivered/a.jpg','assets/delivered/b.jpg']
// desc  : فقرات الخبر [['فقرة بالعربية','English paragraph'], [...]]
// tr    : المدربون (من أسماء ملفات صورهم) ['sayaf-elawad','mohamed-alhadi']
//
// مثال:
// {id:'cil-jeddah-2025', p:22, date:'2025-11', place:['جدة','Jeddah'], client:['شركة ...','... Company'], n:18,
//  img:'assets/delivered/cil-1.jpg', photos:['assets/delivered/cil-2.jpg','assets/delivered/cil-3.jpg'],
//  desc:[['نفّذ المركز برنامج ...','The center delivered ...']], tr:['mohamed-alhadi']},
window.DONE = [
];
