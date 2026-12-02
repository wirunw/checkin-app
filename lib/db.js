import { neon } from '@neondatabase/serverless';

export const sql = neon(process.env.DATABASE_URL);

export function isUuid(s) {
  return typeof s === 'string' && /^[0-9a-f-]{36}$/i.test(s);
}
