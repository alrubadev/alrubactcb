// تسجيل أخطاء المتصفح غير المتوقعة لتظهر في «سجل الأخطاء» بلوحة التحكم
import { clientErr } from '../_p4.js';
export const onRequestPost = (ctx) => clientErr(ctx);
