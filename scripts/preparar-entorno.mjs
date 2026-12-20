// Crea .env (ignorado por git) con secretos locales aleatorios. No imprime ningún valor.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
const destino = '.env';
if (existsSync(destino)) { console.log('.env ya existe: no se modifica.'); process.exit(0); }
const base = readFileSync('.env.example', 'utf8');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = pem => Buffer.from(pem).toString('base64');
const valores = {
  JWT_PRIVATE_KEY: b64(privateKey.export({ type: 'pkcs8', format: 'pem' })),
  JWT_PUBLIC_KEY: b64(publicKey.export({ type: 'spki', format: 'pem' })),
  OTP_PEPPER: randomBytes(32).toString('hex'),
  INTERNAL_SECRET: randomBytes(32).toString('hex'),
  SEED_PASSWORD: 'Demo-' + randomBytes(6).toString('hex') + '-2026'
};
let salida = base;
for (const [k, v] of Object.entries(valores)) salida = salida.replace(new RegExp('^' + k + '=.*$', 'm'), k + '=' + v);
writeFileSync(destino, salida, { mode: 0o600 });
console.log('.env creado con secretos locales nuevos. La contraseña de las cuentas de demostración es SEED_PASSWORD dentro de .env.');
