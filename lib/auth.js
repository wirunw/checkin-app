// ล็อกอินด้วยรหัสผ่านเดียว (APP_PASSWORD ถ้าไม่ตั้งจะใช้ TEACHER_PIN แทน)
// เมื่อรหัสถูก ระบบออกคุกกี้ที่เซ็นด้วย HMAC ไว้ 30 วัน เปลี่ยนรหัสเมื่อไร คุกกี้เก่าใช้ไม่ได้ทันที
import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'rx_auth';
const MAX_AGE = 60 * 60 * 24 * 30;

export function appPassword() {
  return process.env.APP_PASSWORD || process.env.TEACHER_PIN || '';
}

function token() {
  return createHmac('sha256', appPassword() + '|' + (process.env.DATABASE_URL || ''))
    .update('rx-copilot-v1')
    .digest('hex');
}

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function isAuthed(req) {
  if (!appPassword()) return false;
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)rx_auth=([a-f0-9]+)/);
  return Boolean(m && same(m[1], token()));
}

export function checkPassword(pw) {
  return Boolean(appPassword()) && same(pw, appPassword());
}

export function setCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token()}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`);
}

export function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

// ใช้ต้นฟังก์ชัน API: คืน true ถ้าผ่าน ถ้าไม่ผ่านจะตอบ 401 ให้เอง
export function requireAuth(req, res) {
  if (isAuthed(req)) return true;
  res.status(401).json({ ok: false, message: 'กรุณาเข้าสู่ระบบ' });
  return false;
}
