// Backend: บันทึกการเช็คชื่อ (เทียบได้กับฟังก์ชันใน Code.gs ที่เรียกด้วย google.script.run)
import { neon } from '@neondatabase/serverless';

const sql = neon(process.env.DATABASE_URL);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'ใช้ POST เท่านั้น' });
  }

  const { class_code, student_id, full_name } = req.body || {};
  const cls = String(class_code || '').trim().toUpperCase();
  const sid = String(student_id || '').trim();
  const name = String(full_name || '').trim();

  if (!cls || !sid || !name) {
    return res.status(400).json({ ok: false, message: 'กรอกข้อมูลให้ครบทุกช่อง' });
  }

  try {
    // ON CONFLICT: ถ้านักศึกษาคนนี้เช็คชื่อในวิชานี้ไปแล้ว ฐานข้อมูลจะไม่บันทึกซ้ำ
    const rows = await sql`
      INSERT INTO checkins (class_code, student_id, full_name)
      VALUES (${cls}, ${sid}, ${name})
      ON CONFLICT (class_code, student_id) DO NOTHING
      RETURNING checked_at
    `;

    if (rows.length === 0) {
      return res.status(200).json({ ok: true, duplicate: true, message: 'รหัสนี้เช็คชื่อไปแล้ว' });
    }
    return res.status(200).json({ ok: true, checked_at: rows[0].checked_at, message: 'เช็คชื่อเรียบร้อย' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' });
  }
}
