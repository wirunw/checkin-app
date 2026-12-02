// รับบทสนทนาล่าสุด แล้วคืนข้อเสนอแนะ 4 หมวด เรียงจากความน่าจะเป็นมากไปน้อย
import { sql, isUuid } from '../lib/db.js';
import { aiEnabled, chat, extractJson } from '../lib/ai.js';
import { demoSuggest } from '../lib/demo.js';

const CATS = ['questions', 'conditions', 'red_flags', 'recommendations'];

const SYSTEM = `คุณคือระบบช่วยตัดสินใจทางคลินิก (clinical decision support) สำหรับเภสัชกรชุมชนในประเทศไทย
คุณจะได้รับบทสนทนาระหว่างเภสัชกรกับผู้รับบริการที่ถอดเสียงอัตโนมัติ (อาจมีคำผิด และไม่ได้ระบุว่าใครพูด)
และรายการที่เภสัชกรยืนยันแล้ว ให้วิเคราะห์แล้วตอบเป็น JSON เท่านั้น ห้ามมีข้อความอื่น ตามรูปแบบ:
{"questions":[{"text":"...","p":0.0,"why":"..."}],"conditions":[...],"red_flags":[...],"recommendations":[...]}

ความหมายของแต่ละหมวด
- questions: คำถามที่เภสัชกรควรถามต่อ p = ความสำคัญต่อการประเมิน
- conditions: ภาวะที่เป็นไปได้ p = ความน่าจะเป็นจากข้อมูลที่มี (รวมกันไม่เกิน 1)
- red_flags: สัญญาณอันตรายที่ต้องตรวจหรือส่งต่อ p = ความเกี่ยวข้องกับเคสนี้
- recommendations: ทางเลือกการดูแลหรือยา p = ความเหมาะสม

กติกา
- แต่ละหมวดไม่เกิน 4 รายการ เรียงจาก p มากไปน้อย p อยู่ระหว่าง 0 ถึง 1
- text สั้น กระชับ ภาษาไทย ไม่เกิน 1 บรรทัด why สั้นไม่เกิน 15 คำ
- ถ้าข้อมูลยังน้อย ให้เน้นหมวด questions และให้ p ของ conditions ต่ำตามจริง
- ยึดหลักการใช้ยาอย่างสมเหตุผล (RDU) ระบุยาด้วยชื่อสามัญ ไม่ระบุขนาดยาถ้ายังไม่รู้อายุหรือน้ำหนัก
- ไม่ซ้ำกับรายการที่เภสัชกรเลือกไปแล้ว และไม่ถามสิ่งที่ผู้รับบริการตอบไปแล้ว
- นี่เป็นข้อเสนอให้เภสัชกรพิจารณา ไม่ใช่การวินิจฉัย`;

function normalize(raw) {
  const out = {};
  for (const k of CATS) {
    const arr = Array.isArray(raw?.[k]) ? raw[k] : [];
    out[k] = arr
      .filter((x) => x && typeof x.text === 'string' && x.text.trim())
      .map((x) => ({
        text: x.text.trim().slice(0, 200),
        p: Math.max(0, Math.min(1, Number(x.p) || 0)),
        ...(x.why ? { why: String(x.why).slice(0, 120) } : {}),
      }))
      .sort((a, b) => b.p - a.p)
      .slice(0, 4);
  }
  return out;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const { session_id, transcript = '', selected = [] } = req.body || {};
  const text = String(transcript).slice(-6000);
  const sel = Array.isArray(selected) ? selected.slice(0, 40) : [];
  const t0 = Date.now();

  let source = 'demo';
  let result;
  let warning;
  try {
    if (aiEnabled()) {
      const selLines = sel.map((s) => `- [${s.category}] ${s.text}`).join('\n') || '- (ยังไม่มี)';
      const reply = await chat([
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `บทสนทนา:\n${text || '(ยังไม่มี)'}\n\nรายการที่เภสัชกรเลือกแล้ว:\n${selLines}` },
      ]);
      result = normalize(extractJson(reply));
      source = 'ai';
    }
  } catch (err) {
    console.error(err);
    warning = 'AI ตอบไม่ได้ ใช้โหมดสาธิตแทน';
  }
  if (!result) result = demoSuggest(text, sel.map((s) => s.text));

  const latency = Date.now() - t0;
  if (isUuid(session_id)) {
    try {
      await sql`INSERT INTO rx_suggestions (session_id, source, payload, latency_ms)
                VALUES (${session_id}, ${source}, ${JSON.stringify(result)}, ${latency})`;
    } catch (err) {
      console.error(err);
    }
  }
  return res.json({ ok: true, source, latency_ms: latency, warning, ...result });
}
