-- ตารางเดียวของแอป เทียบได้กับ Sheet หนึ่งแท็บ
CREATE TABLE checkins (
  id          SERIAL PRIMARY KEY,
  class_code  TEXT NOT NULL,
  student_id  TEXT NOT NULL,
  full_name   TEXT NOT NULL,
  checked_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (class_code, student_id)
);
