import { diffDays } from './dates';

export interface Formula { gestas: number; partos: number; cesareas: number; abortos: number }
/** RN-10: partos + cesáreas + abortos no superan las gestas; con embarazo actual, el máximo es gestas - 1. */
export function formulaProblem(f: Formula, embarazoActual: boolean): string | null {
  const values = [f.gestas, f.partos, f.cesareas, f.abortos];
  if (values.some(v => !Number.isInteger(v) || v < 0 || v > 20)) return 'La fórmula obstétrica debe usar números enteros entre 0 y 20';
  const previos = f.partos + f.cesareas + f.abortos;
  const maximo = embarazoActual ? f.gestas - 1 : f.gestas;
  if (embarazoActual && f.gestas < 1) return 'Con un embarazo actual, las gestas deben ser al menos 1';
  if (previos > maximo) return embarazoActual
    ? 'Partos, cesáreas y abortos no pueden superar las gestas anteriores al embarazo actual'
    : 'Partos, cesáreas y abortos no pueden superar el número de gestas';
  return null;
}
export const SEMANAS_MAXIMAS_FUM = 45;
export function fumProblem(fum: string, today: string): string | null {
  const days = diffDays(fum, today);
  if (days < 0) return 'La fecha de última menstruación no puede ser futura';
  if (days > SEMANAS_MAXIMAS_FUM * 7) return 'La fecha de última menstruación supera las ' + SEMANAS_MAXIMAS_FUM + ' semanas';
  return null;
}
export function gestationWeeks(fum: string, today: string): { semanas: number; dias: number } {
  const days = Math.max(0, diffDays(fum, today));
  return { semanas: Math.floor(days / 7), dias: days % 7 };
}
/** Fecha probable de parto por regla de Naegele (FUM + 280 días). Orientativa; no sustituye el criterio profesional. */
export function probableDeliveryDate(fum: string): string {
  const d = new Date(fum + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 280); return d.toISOString().slice(0, 10);
}
