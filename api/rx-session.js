// จัดการเคส: สร้างเคสใหม่ / บันทึกประโยคที่ถอดเสียงได้ / บันทึกตัวเลือกที่เภสัชกรกด / ดูเคสย้อนหลัง
import { sql, isUuid } from '../lib/db.js';
import { requireAuth } from '../lib/auth.js';

const CATEGORIES = ['questions', 'conditions', 'red_flags', 'recommendations'];

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;
  try {
    if (req.method === 'GET') {
      if (req.query.list) {
        const rows = await sql`
          SELECT s.id, s.created_at, s.summary IS NOT NULL AS has_summary,
                 (SELECT count(*) FROM rx_segments g WHERE g.session_id = s.id)::int AS segments,
                 (SELECT count(*) FROM rx_selections c WHERE c.session_id = s.id)::int AS selections
          FROM rx_sessions s ORDER BY s.created_at DESC LIMIT 20`;
        return res.json({ ok: true, sessions: rows });
      }
      const id = req.query.id;
      if (!isUuid(id)) return res.status(400).json({ ok: false, message: 'id ไม่ถูกต้อง' });
      const [session] = await sql`SELECT * FROM rx_sessions WHERE id = ${id}`;
      if (!session) return res.status(404).json({ ok: false, message: 'ไม่พบเคส' });
      const segments = await sql`SELECT text, created_at FROM rx_segments WHERE session_id = ${id} ORDER BY id`;
      const selections = await sql`SELECT category, text, probability, created_at FROM rx_selections WHERE session_id = ${id} ORDER BY id`;
      return res.json({ ok: true, session, segments, selections });
    }

    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    const { action, session_id, text, category, probability } = req.body || {};

    if (action === 'create') {
      const [row] = await sql`INSERT INTO rx_sessions DEFAULT VALUES RETURNING id, created_at`;
      return res.json({ ok: true, ...row });
    }

    if (!isUuid(session_id)) return res.status(400).json({ ok: false, message: 'session_id ไม่ถูกต้อง' });
    const clean = String(text || '').trim().slice(0, 2000);

    if (action === 'segment') {
      if (!clean) return res.status(400).json({ ok: false });
      await sql`INSERT INTO rx_segments (session_id, text) VALUES (${session_id}, ${clean})`;
      return res.json({ ok: true });
    }

    if (action === 'select') {
      if (!clean || !CATEGORIES.includes(category)) return res.status(400).json({ ok: false });
      const p = Number.isFinite(Number(probability)) ? Number(probability) : null;
      await sql`INSERT INTO rx_selections (session_id, category, text, probability) VALUES (${session_id}, ${category}, ${clean}, ${p})`;
      return res.json({ ok: true });
    }

    if (action === 'unselect') {
      await sql`DELETE FROM rx_selections WHERE session_id = ${session_id} AND text = ${clean}`;
      return res.json({ ok: true });
    }

    return res.status(400).json({ ok: false, message: 'action ไม่รู้จัก' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: 'ระบบขัดข้อง' });
  }
}
