// GET = ตรวจว่าล็อกอินอยู่ไหม · POST {password} = เข้าสู่ระบบ · DELETE = ออกจากระบบ
import { isAuthed, checkPassword, setCookie, clearCookie } from '../lib/auth.js';

export default async function handler(req, res) {
  if (req.method === 'GET') return res.json({ ok: isAuthed(req) });

  if (req.method === 'DELETE') {
    clearCookie(res);
    return res.json({ ok: true });
  }

  if (req.method === 'POST') {
    const { password } = req.body || {};
    if (checkPassword(String(password || ''))) {
      setCookie(res);
      return res.json({ ok: true });
    }
    await new Promise((r) => setTimeout(r, 700)); // หน่วงเวลาเมื่อรหัสผิด กันการเดารหัสรัว ๆ
    return res.status(401).json({ ok: false, message: 'รหัสผ่านไม่ถูกต้อง' });
  }

  return res.status(405).json({ ok: false });
}
