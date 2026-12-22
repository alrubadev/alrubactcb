// إحصاءات الزيارات: عدّادات يومية مجمّعة بلا أي بيانات شخصية (لا عنوان جهاز ولا بريد)
import { track } from '../_p4.js';
export const onRequestPost = (ctx) => track(ctx);
