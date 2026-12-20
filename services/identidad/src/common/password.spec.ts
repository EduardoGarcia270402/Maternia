import { hashPassword, verifyPassword } from './password';

describe('password', () => {
  it('verifica una contraseña correcta', async () => {
    const h = await hashPassword('Clave-Segura-2026');
    expect(await verifyPassword('Clave-Segura-2026', h)).toBe(true);
  });
  it('rechaza una contraseña incorrecta', async () => {
    expect(await verifyPassword('otra', await hashPassword('Clave-Segura-2026'))).toBe(false);
  });
  it('genera sales distintas para la misma contraseña', async () => {
    expect(await hashPassword('x')).not.toBe(await hashPassword('x'));
  });
  it('rechaza cuando no hay hash (usuario inexistente) sin lanzar error', async () => {
    expect(await verifyPassword('lo-que-sea', null)).toBe(false);
  });
  it('rechaza un hash corrupto', async () => expect(await verifyPassword('x', 'sin-separador')).toBe(false));
});
