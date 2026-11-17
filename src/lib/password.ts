import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

/** Hash password menggunakan scrypt (format: scrypt$salt$hash). */
export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(plain, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPasswordHash(plain: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith('scrypt$')) {
    const [, salt, hash] = stored.split('$');
    if (!salt || !hash) return false;
    const candidate = scryptSync(plain, salt, 32);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === candidate.length && timingSafeEqual(expected, candidate);
  }
  // Kompatibilitas data lama / data uji pada YukJalan_SQL.sql
  return stored === plain;
}
