// สรุปเคสเป็นบันทึกแบบ SOAP จากบทสนทนาและรายการที่เภสัชกรเลือก แล้วเก็บลงฐานข้อมูล
import { sql, isUuid } from '../lib/db.js';
import { requireAuth } from '../lib/auth.js';
import { aiEnabled, chat } from '../lib/ai.js';
import { demoSummary } from '../lib/demo.js';

const SYSTEM = `คุณช่วยเภสัชกรชุมชนเขียนบันทึกการให้บริการแบบ SOAP เป็นภาษาไทย กระชับ อ่านง่าย
ใช้เฉพาะข้อมูลที่มีในบทสนทนาและรายการที่เภสัชกรยืนยัน ห้ามเติมข้อมูลที่ไม่มี ถ้าข้อมูลส่วนไหนไม่มีให้เขียนว่า "ไม่มีข้อมูล"
ไม่ใส่ชื่อหรือข้อมูลที่ระบุตัวผู้รับบริการ ปิดท้ายด้วยหัวข้อ "สิ่งที่ต้องติดตาม" ถ้ามี`;

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const { session_id } = req.body || {};
  if (!isUuid(session_id)) return res.status(400).json({ ok: false, message: 'session_id ไม่ถูกต้อง' });

  try {
    const segs = await sql`SELECT text FROM rx_segments WHERE session_id = ${session_id} ORDER BY id`;
    const sels = await sql`SELECT category, text FROM rx_selections WHERE session_id = ${session_id} ORDER BY id`;
    const transcript = segs.map((s) => s.text).join(' ');

    let summary;
    let source = 'demo';
    if (aiEnabled()) {
      try {
        const selLines = sels.map((s) => `- [${s.category}] ${s.text}`).join('\n') || '- (ไม่มี)';
        summary = await chat(
          [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: `บทสนทนา:\n${transcript || '(ไม่มี)'}\n\nรายการที่เภสัชกรยืนยัน:\n${selLines}` },
          ],
          { temperature: 0.1, maxTokens: 900, fast: false }
        );
        source = 'ai';
      } catch (err) {
        console.error(err);
      }
    }
    if (!summary) summary = demoSummary(transcript, sels);

    await sql`UPDATE rx_sessions SET summary = ${summary}, ended_at = now() WHERE id = ${session_id}`;
    return res.json({ ok: true, source, summary });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, message: 'ระบบขัดข้อง' });
  }
}
