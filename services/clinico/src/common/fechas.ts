import { toIso } from '@maternia/shared';
/** Las columnas DATE de Prisma llegan como Date en UTC; se manejan como 'AAAA-MM-DD'. */
export const dia = (iso: string) => new Date(iso + 'T00:00:00Z');
export const iso = (d: Date | null | undefined) => (d ? toIso(d) : null);
/** Inicio del día en America/Guayaquil (UTC-5). */
export const inicioDia = (isoDate: string) => new Date(isoDate + 'T05:00:00Z');
export const finDia = (isoDate: string) => new Date(inicioDia(isoDate).getTime() + 86400000);
export function formatoCita(fecha: Date): string {
  return fecha.toLocaleString('es-EC', { timeZone: 'America/Guayaquil', dateStyle: 'long', timeStyle: 'short' });
}
export const nombreCompleto = (p: { nombres: string; apellidos: string }) => `${p.nombres} ${p.apellidos}`;
