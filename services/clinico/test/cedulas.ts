import { validEcuadorId } from '@maternia/shared';
/** Genera una cédula ecuatoriana con dígito verificador válido (datos ficticios para pruebas). */
export function cedulaFicticia(semilla: number): string {
  const base = '17' + String(semilla % 10_000_000).padStart(7, '0').replace(/^(.)(.)/, (_m, a) => (Number(a) > 5 ? '1' : a) + _m[1]);
  for (let d = 0; d < 10; d++) if (validEcuadorId(base.slice(0, 9) + d)) return base.slice(0, 9) + d;
  throw new Error('sin dígito válido');
}
