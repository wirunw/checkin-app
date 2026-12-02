// เรียก LLM ผ่าน API แบบ OpenAI-compatible (ใช้ได้กับหลายเจ้า เปลี่ยนแค่ค่าใน Environment Variables)
//   AI_API_KEY  — คีย์ของผู้ให้บริการ (ถ้าไม่ตั้ง ระบบจะใช้โหมดสาธิต)
//   AI_BASE_URL — เช่น https://api.openai.com/v1 หรือ endpoint ของผู้ให้บริการอื่นที่รองรับรูปแบบเดียวกัน
//   AI_MODEL    — ชื่อโมเดลของผู้ให้บริการนั้น

export function aiEnabled() {
  return Boolean(process.env.AI_API_KEY);
}

export async function chat(messages, { temperature = 0.2, maxTokens = 1200 } = {}) {
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.AI_API_KEY,
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || 'gpt-4o-mini',
      messages,
      temperature,
      max_tokens: maxTokens,
      // GLM ของ Z.ai เปิดโหมดคิดยาวได้ ปิดไว้เพื่อให้ตอบเร็วพอสำหรับข้อเสนอแบบเรียลไทม์
      ...(/z\.ai|bigmodel\.cn/.test(base) ? { thinking: { type: 'disabled' } } : {}),
    }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error('AI API ' + res.status + ': ' + detail);
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// ดึง JSON ออกจากคำตอบ แม้โมเดลจะห่อด้วย ```json หรือมีข้อความอื่นปน
export function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('AI ไม่ได้ตอบเป็น JSON');
  return JSON.parse(text.slice(start, end + 1));
}
