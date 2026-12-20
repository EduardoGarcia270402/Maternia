// Guarda TELEGRAM_BOT_TOKEN en .env tras comprobarlo con Telegram. No imprime el token.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { resolve } from 'node:path';

const ruta = resolve(process.cwd(), '.env');
if (!existsSync(ruta)) { console.error('No existe .env. Ejecuta primero: npm run preparar'); process.exit(1); }

const rl = createInterface({ input: process.stdin, output: process.stdout });
const entrada = process.argv[2] || (await rl.question('Pega el token de @BotFather y pulsa Enter: '));
// Acepta el token aunque venga pegado junto con otro texto de BotFather.
const encontrado = /\d{6,12}:[A-Za-z0-9_-]{30,}/.exec(entrada);
const token = encontrado ? encontrado[0] : entrada.trim();
rl.close();
if (!/^\d{6,12}:[A-Za-z0-9_-]{30,}$/.test(token)) { console.error('Eso no parece un token de BotFather (se ve así: 123456789:AAH...). No se guardó nada.'); process.exit(1); }

let usuario;
try {
  const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(10000) });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) { console.error(`Telegram respondió ${r.status}: ${d.description ?? 'sin detalle'}. No se guardó nada.`); process.exit(1); }
  usuario = d.result.username;
} catch (e) {
  console.error('No se pudo hablar con Telegram (' + (e.cause?.code || e.message) + '). No se guardó nada.');
  process.exit(1);
}

const lineas = readFileSync(ruta, 'utf8').split('\n').filter(l => !/^\s*(TELEGRAM_BOT_TOKEN|TELEGRAM_MODE)\s*=/.test(l));
while (lineas.length && lineas[lineas.length - 1] === '') lineas.pop();
lineas.push(`TELEGRAM_BOT_TOKEN=${token}`, '');
writeFileSync(ruta, lineas.join('\n'), { mode: 0o600 });
console.log(`Listo: bot @${usuario} conectado. Reinicia "npm run dev" para que lo use.`);
