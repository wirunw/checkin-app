# เช็คชื่อเข้าเรียน (checkin-app)

แอปตัวอย่างสามชั้น: หน้าเว็บ + backend + ฐานข้อมูล บน Vercel และ Neon (ฟรีทั้งหมด)

## เทียบกับ Google Apps Script

| ของเดิม (Google) | ของใหม่ | ไฟล์ในโปรเจกต์นี้ |
|---|---|---|
| `Index.html` ใน Apps Script | หน้าเว็บบน Vercel | `index.html`, `teacher.html` |
| ฟังก์ชันใน `Code.gs` | ไฟล์ใน `/api` (หนึ่งไฟล์ หนึ่งฟังก์ชัน) | `api/checkin.js`, `api/list.js` |
| `google.script.run.checkin(data)` | `fetch('/api/checkin', {...})` | ใน `index.html` |
| Google Sheet หนึ่งแท็บ | ตาราง `checkins` ใน Neon Postgres | ดู `schema.sql` |
| `SpreadsheetApp...appendRow()` | `INSERT INTO checkins ...` | `api/checkin.js` |
| Script Properties | Environment Variables ใน Vercel | `DATABASE_URL`, `TEACHER_PIN` |
| กด Deploy ใน editor | `git push` แล้ว Vercel deploy ให้เอง | - |

## วิธีใช้

- นักศึกษา: เปิด `https://<โดเมน>/?class=PM360` (ทำเป็น QR ติดหน้าห้องได้)
- อาจารย์: เปิด `https://<โดเมน>/teacher.html` ใส่รหัสวิชาและ PIN

## ค่าที่ต้องตั้งใน Vercel (Settings → Environment Variables)

- `DATABASE_URL` — connection string จาก Neon
- `TEACHER_PIN` — PIN สำหรับหน้าอาจารย์

## จุดที่ฐานข้อมูลช่วยแทนโค้ด

ตาราง `checkins` มีกฎ `UNIQUE (class_code, student_id)` นักศึกษาคนเดียวจึงเช็คชื่อซ้ำในวิชาเดียวกันไม่ได้
ต่อให้กดพร้อมกันสองเครื่อง ฐานข้อมูลก็กันให้เอง ไม่ต้องเขียนโค้ดวนหาแถวซ้ำแบบใน Sheet
