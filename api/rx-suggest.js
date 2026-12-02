// รับบทสนทนาล่าสุด แล้วสตรีมข้อเสนอแนะกลับไปทีละรายการ (NDJSON) เพื่อให้หน้าจอแสดงได้ทันทีที่ AI คิดออก
// เหตุการณ์ที่ส่ง: {type:"start"} → {type:"item", cat, text, p, why} ... → {type:"done", ...}
import { sql, isUuid } from '../lib/db.js';
import { aiEnabled, chatStream, extractJson } from '../lib/ai.js';
import { demoSuggest } from '../lib/demo.js';
import { requireAuth } from '../lib/auth.js';

const CODE = { Q: 'questions', C: 'conditions', R: 'red_flags', M: 'recommendations' };
const CATS = Object.values(CODE);

const SYSTEM = `คุณคือระบบช่วยตัดสินใจทางคลินิกสำหรับเภสัชกรชุมชนในประเทศไทย
อ่านบทสนทนาที่ถอดเสียงอัตโนมัติ (อาจมีคำผิด ไม่ระบุผู้พูด) และรายการที่เภสัชกรยืนยันแล้ว
แล้วตอบเป็นบรรทัด บรรทัดละ 1 รายการ รูปแบบ:
หมวด|p|ข้อความ|เหตุผลสั้น
หมวด: Q=คำถามที่ควรถามต่อ, R=สัญญาณอันตรายที่ต้องตรวจหรือส่งต่อ, C=ภาวะที่เป็นไปได้, M=ทางเลือกการดูแลหรือยา
p: ตัวเลข 0-1 (Q=ความสำคัญ, R=ความเกี่ยวข้อง, C=ความน่าจะเป็น รวมกันไม่เกิน 1, M=ความเหมาะสม)
ลำดับการตอบ: Q ทั้งหมดก่อน แล้ว R แล้ว C แล้ว M ในแต่ละหมวดเรียง p จากมากไปน้อย หมวดละไม่เกิน 3 รายการ
ข้อความภาษาไทย สั้น ไม่เกิน 1 บรรทัด เหตุผลไม่เกิน 12 คำ ห้ามมีข้อความอื่นนอกจากบรรทัดรายการ
ข้อมูลยังน้อยให้เน้น Q และให้ p ของ C ต่ำตามจริง ยึดหลัก RDU ใช้ชื่อยาสามัญ ไม่ระบุขนาดยาถ้าไม่รู้อายุหรือน้ำหนัก
ไม่ซ้ำกับรายการที่เภสัชกรเลือกแล้ว ไม่ถามสิ่งที่ตอบไปแล้ว นี่เป็นข้อเสนอให้เภสัชกรพิจารณา ไม่ใช่การวินิจฉัย`;

function parseLine(line) {
  const parts = line.replace(/^[-*\s]+/, '').split('|').map((s) => s.trim());
  const cat = CODE[(parts[0] || '').toUpperCase()];
  const p = Number(parts[1]);
  const text = parts[2];
  if (!cat || !text || !Number.isFinite(p)) return null;
  return { cat, text: text.slice(0, 200), p: Math.max(0, Math.min(1, p)), ...(parts[3] ? { why: parts[3].slice(0, 120) } : {}) };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  if (!requireAuth(req, res)) return;

  const { session_id, transcript = '', selected = [] } = req.body || {};
  const text = String(transcript).slice(-6000);
  const sel = Array.isArray(selected) ? selected.slice(0, 40) : [];
  const t0 = Date.now();
  let firstMs = null;
  const items = [];

  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  const send = (obj) => res.write(JSON.stringify(obj) + '\n');
  const emit = (it) => {
    if (firstMs === null) firstMs = Date.now() - t0;
    items.push(it);
    send({ type: 'item', ...it });
  };

  let source = 'demo';
  let warning;
  send({ type: 'start', ai: aiEnabled() });

  if (aiEnabled()) {
    try {
      const selLines = sel.map((s) => `- [${s.category}] ${s.text}`).join('\n') || '- (ยังไม่มี)';
      let buf = '';
      const full = await chatStream(
        [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `บทสนทนา:\n${text || '(ยังไม่มี)'}\n\nรายการที่เภสัชกรเลือกแล้ว:\n${selLines}` },
        ],
        (piece) => {
          buf += piece;
          let nl;
          while ((nl = buf.indexOf('\n')) !== -1) {
            const it = parseLine(buf.slice(0, nl));
            buf = buf.slice(nl + 1);
            if (it) emit(it);
          }
        }
      );
      const last = parseLine(buf);
      if (last) emit(last);
      // เผื่อโมเดลตอบเป็น JSON แทนรูปแบบบรรทัด
      if (!items.length && full.includes('{')) {
        const j = extractJson(full);
        for (const cat of CATS) for (const x of j[cat] || []) emit({ cat, text: String(x.text), p: Number(x.p) || 0, why: x.why });
      }
      if (items.length) source = 'ai';
      else warning = 'AI ไม่ได้ส่งรายการกลับมา ใช้โหมดสาธิตแทน';
    } catch (err) {
      console.error(err);
      warning = 'AI ตอบไม่ได้ ใช้โหมดสาธิตแทน';
    }
  }

  if (source === 'demo') {
    const d = demoSuggest(text, sel.map((s) => s.text));
    for (const cat of CATS) for (const x of d[cat]) emit({ cat, ...x });
  }

  const latency = Date.now() - t0;
  if (isUuid(session_id)) {
    const payload = Object.fromEntries(CATS.map((c) => [c, items.filter((i) => i.cat === c)]));
    try {
      await sql`INSERT INTO rx_suggestions (session_id, source, payload, latency_ms)
                VALUES (${session_id}, ${source}, ${JSON.stringify(payload)}, ${latency})`;
    } catch (err) {
      console.error(err);
    }
  }
  send({ type: 'done', source, latency_ms: latency, first_ms: firstMs, warning });
  res.end();
}
