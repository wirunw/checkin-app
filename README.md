# Pharmacy apps on Vercel + Neon

โปรเจกต์ทดลองสถาปัตยกรรมสามชั้น (หน้าเว็บ + backend + ฐานข้อมูล) บนแพ็กเกจฟรีของ Vercel และ Neon มีสองแอปอยู่ใน repo เดียวกัน

## 1. Rx Copilot — ผู้ช่วยเภสัชกรขณะให้คำปรึกษา (`/`)

กดเริ่มฟัง ระบบถอดเสียงภาษาไทยแบบสด แล้วเสนอแนะ 4 หมวดระหว่างสนทนา เรียงจากความน่าจะเป็นมากไปน้อย
(คำถามถัดไป · ภาวะที่เป็นไปได้ · สัญญาณอันตราย · ทางเลือกการดูแล) เภสัชกรแตะยืนยันรายการที่เห็นด้วย
รายการนั้นจะกลายเป็นบริบทของข้อเสนอรอบถัดไป จบเคสกดสรุปเป็นบันทึก SOAP

| ชั้น | ไฟล์ | หน้าที่ |
|---|---|---|
| หน้าเว็บ | `index.html` | ไมโครโฟน (Web Speech API, th-TH), แสดงข้อเสนอ, เลือก, สรุป |
| backend | `api/rx-session.js` | สร้างเคส, บันทึกประโยค, บันทึกการเลือก, ดูเคสย้อนหลัง |
| backend | `api/rx-suggest.js` | ส่งบทสนทนาให้ AI แล้วคืนข้อเสนอที่เรียงลำดับแล้ว |
| backend | `api/rx-summary.js` | สรุปเคสเป็น SOAP |
| ใช้ร่วม | `lib/ai.js`, `lib/demo.js`, `lib/db.js` | ตัวเรียก AI, โหมดสาธิต, ตัวเชื่อมฐานข้อมูล |
| ฐานข้อมูล | ตาราง `rx_sessions`, `rx_segments`, `rx_suggestions` (JSONB), `rx_selections` | เก็บทุกเคสไว้ทบทวนและทำวิจัย |

### เชื่อม AI (ตั้งใน Vercel → Settings → Environment Variables แล้ว Redeploy)

- `AI_API_KEY` — คีย์ของผู้ให้บริการ (ไม่ตั้ง = โหมดสาธิตที่ใช้กฎคำสำคัญ)
- `AI_BASE_URL` — endpoint แบบ OpenAI-compatible เช่น `https://api.openai.com/v1`
- `AI_MODEL` — ชื่อโมเดล

## 2. เช็คชื่อเข้าเรียน (`/checkin.html`, `/teacher.html`)

- นักศึกษา: `/checkin.html?class=PM360`
- อาจารย์: `/teacher.html` ใส่รหัสวิชาและ PIN

## ค่าที่ต้องมีใน Vercel

`DATABASE_URL` (Neon), `TEACHER_PIN` และค่า AI สามตัวข้างบนเมื่อพร้อม
