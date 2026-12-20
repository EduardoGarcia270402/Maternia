// Búsqueda sencilla de secretos en los archivos versionados (RSK-05). No imprime el valor encontrado.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const patrones = [
  ['clave privada', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['token de bot de Telegram', /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/],
  ['clave de acceso de AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['token de GitHub', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ['JWT incrustado', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/]
];
const archivos = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean)
  .filter(f => !/package-lock\.json$|\.(png|jpg|svg|ico|woff2?)$/.test(f) && f !== 'scripts/revisar-secretos.mjs');
let hallazgos = 0;
for (const f of archivos) {
  let texto; try { texto = readFileSync(f, 'utf8'); } catch { continue; }
  for (const [nombre, re] of patrones) if (re.test(texto)) { console.error(`Posible ${nombre} en ${f}`); hallazgos++; }
}
if (hallazgos) { console.error(`${hallazgos} hallazgo(s). Revisa y rota las credenciales si eran reales.`); process.exit(1); }
console.log(`Sin secretos evidentes en ${archivos.length} archivos versionados.`);
