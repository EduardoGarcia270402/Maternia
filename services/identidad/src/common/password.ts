import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCb) as (p: string, s: string, n: number) => Promise<Buffer>;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await scrypt(password, salt, 64)).toString('hex');
}
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  // Con hash ausente se compara igualmente para no revelar si el correo existe por tiempo de respuesta.
  const [salt, key] = (stored ?? 'x:' + '0'.repeat(128)).split(':');
  try {
    const derived = await scrypt(password, salt, 64);
    const expected = Buffer.from(key, 'hex');
    return !!stored && expected.length === derived.length && timingSafeEqual(derived, expected);
  } catch { return false; }
}
