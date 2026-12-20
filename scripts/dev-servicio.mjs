// Desarrollo de un microservicio: compila con tsc (Nest necesita los metadatos de decoradores que tsx no emite),
// copia el cliente de Prisma y reinicia el proceso al cambiar el código. Es el mismo camino que usa producción.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const servicio = process.argv[2];
if (!servicio) { console.error('Uso: node scripts/dev-servicio.mjs <servicio>'); process.exit(1); }
const cwd = fileURLToPath(new URL('../services/' + servicio, import.meta.url));
const tscBin = createRequire(import.meta.url).resolve('typescript/bin/tsc');
// El paquete compartido se recompila en paralelo: se reintenta por si sus archivos están a medio escribir.
let compilar;
for (let intento = 1; intento <= 4; intento++) {
  compilar = spawnSync(process.execPath, [tscBin, '-p', 'tsconfig.build.json'], { cwd, stdio: 'inherit' });
  if (compilar.status === 0) break;
  if (intento < 4) await new Promise(r => setTimeout(r, 3000));
}
if (compilar.status !== 0) { console.error('La compilación inicial falló.', compilar.error?.message ?? 'estado ' + compilar.status + ' señal ' + compilar.signal); process.exit(1); }
cpSync(resolve(cwd, 'generated'), resolve(cwd, 'dist/generated'), { recursive: true });
const tsc = spawn(process.execPath, [tscBin, '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput'], { cwd, stdio: 'inherit' });
const app = spawn(process.execPath, ['--watch', '--watch-preserve-output', 'dist/src/main.js'], { cwd, stdio: 'inherit' });
const salir = () => { tsc.kill(); app.kill(); process.exit(0); };
process.on('SIGINT', salir); process.on('SIGTERM', salir);
app.on('exit', code => { tsc.kill(); process.exit(code ?? 0); });
