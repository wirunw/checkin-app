// Backend: ดึงรายชื่อคนที่เช็คชื่อแล้วในวิชาหนึ่ง (สำหรับอาจารย์ ต้องใส่ PIN)
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

export default async function handler(req, res) {
  const cls = String(req.query.class || '').trim().toUpperCase();
  const pin = String(req.query.pin || '');

  if (!process.env.TEACHER_PIN || pin !== process.env.TEACHER_PIN) {
    return res.status(401).json({ ok: false, message: 'PIN ไม่ถูกต้อง' });
  }
  if (!cls) {
    return res.status(400).json({ ok: false, message: 'ระบุรหัสวิชา' });
  }

  try {
    const rows = await sql`
      SELECT student_id, full_name, checked_at
      FROM checkins
      WHERE class_code = ${cls}
      ORDER BY checked_at
    `;
    return res.status(200).json({ ok: true, class_code: cls, count: rows.length, rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: 'ระบบขัดข้อง' });
  }
}
