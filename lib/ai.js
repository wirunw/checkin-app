// เรียก LLM ผ่าน API แบบ OpenAI-compatible (ใช้ได้กับหลายเจ้า เปลี่ยนแค่ค่าใน Environment Variables)
//   AI_API_KEY    — คีย์ของผู้ให้บริการ (ถ้าไม่ตั้ง ระบบจะใช้โหมดสาธิต)
//   AI_BASE_URL   — เช่น https://api.z.ai/api/paas/v4
//   AI_MODEL      — โมเดลหลัก ใช้สรุปเคส
//   AI_MODEL_FAST — (ไม่บังคับ) โมเดลเร็ว ใช้กับข้อเสนอแนะแบบเรียลไทม์ ถ้าไม่ตั้งจะใช้ AI_MODEL

export function aiEnabled() {
  return Boolean(process.env.AI_API_KEY);
}

function base() {
  return (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
}

function body(messages, { temperature, maxTokens, fast, stream }) {
  const model = (fast && process.env.AI_MODEL_FAST) || process.env.AI_MODEL || 'gpt-4o-mini';
  return JSON.stringify({
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    stream,
    // GLM ของ Z.ai เปิดโหมดคิดยาวได้ ปิดไว้เพื่อให้ตอบเร็ว
    ...(/z\.ai|bigmodel\.cn/.test(base()) ? { thinking: { type: 'disabled' } } : {}),
  });
}

async function post(payload, signal) {
  const res = await fetch(base() + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.AI_API_KEY },
    body: payload,
    signal,
  });
  if (!res.ok) throw new Error('AI API ' + res.status + ': ' + (await res.text()).slice(0, 300));
  return res;
}

export async function chat(messages, { temperature = 0.2, maxTokens = 1200, fast = false } = {}) {
  const res = await post(body(messages, { temperature, maxTokens, fast, stream: false }));
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// แบบสตรีม: เรียก onText(ข้อความที่ได้เพิ่ม) ทุกครั้งที่โมเดลส่งคำมา คืนข้อความทั้งหมดเมื่อจบ
export async function chatStream(messages, onText, { temperature = 0.2, maxTokens = 700, fast = true, signal } = {}) {
  const res = await post(body(messages, { temperature, maxTokens, fast, stream: true }), signal);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let full = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return full;
      try {
        const piece = JSON.parse(data).choices?.[0]?.delta?.content;
        if (piece) {
          full += piece;
          onText(piece);
        }
      } catch {}
    }
  }
  return full;
}

export function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('AI ไม่ได้ตอบเป็น JSON');
  return JSON.parse(text.slice(start, end + 1));
}
