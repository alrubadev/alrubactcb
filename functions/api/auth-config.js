// إعدادات تسجيل الدخول للوحة التحكم (قيم عامة غير سرية)
import { json } from '../_lib.js';

export async function onRequestGet({ env }) {
  return json({ url: String(env.SUPABASE_URL || '').trim().replace(/\/+$/, ''), key: String(env.SUPABASE_PUBLISHABLE_KEY || '').trim() });
}
