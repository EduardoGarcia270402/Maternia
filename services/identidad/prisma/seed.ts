import { config } from 'dotenv';
import { resolve } from 'node:path';
config({ path: resolve(process.cwd(), '../../.env') });
import { PrismaClient } from '../generated/client';
import { hashPassword } from '../src/common/password';

// Cédulas de prueba con dígito verificador válido (datos ficticios).
const cuentas = [
  { correo: 'admin@maternia.test', cedula: '1713175071', nombres: 'Administrador', apellidos: 'Técnico', rol: 'ADMIN_TECNICO' as const },
  { correo: 'obstetra@maternia.test', cedula: '1710034065', nombres: 'Jennifer', apellidos: 'Soto', rol: 'OBSTETRA' as const },
  { correo: 'enfermeria@maternia.test', cedula: '1104680135', nombres: 'Enfermera', apellidos: 'Demostración', rol: 'ENFERMERIA' as const }
];
async function main() {
  const db = new PrismaClient();
  const esProduccion = process.env.NODE_ENV === 'production';
  const clave = process.env.SEED_PASSWORD;
  if (!clave) throw new Error('SEED_PASSWORD es obligatorio (ejecuta `npm run preparar`)');
  for (const c of cuentas) {
    // En producción solo se crea el administrador inicial.
    if (esProduccion && c.rol !== 'ADMIN_TECNICO') continue;
    await db.usuario.upsert({ where: { correo: c.correo }, update: {}, create: { ...c, estado: 'ACTIVA', passwordHash: await hashPassword(clave) } });
  }
  await db.$disconnect();
  console.log('Cuentas de demostración listas.');
}
main().catch(e => { console.error(e); process.exit(1); });
