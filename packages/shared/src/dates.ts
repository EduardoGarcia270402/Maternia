const ISO = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
export function toIso(date: Date): string { return date.toISOString().slice(0, 10); }
/** Fecha de hoy en la zona horaria del consultorio (America/Guayaquil, UTC-5 sin horario de verano). */
export function todayIso(now: Date = new Date()): string { return toIso(new Date(now.getTime() - 5 * 3600000)); }
export function addDays(date: string, days: number): string {
  if (!isIsoDate(date) || !Number.isSafeInteger(days)) throw new Error('Fecha o intervalo inválido');
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}
export function diffDays(from: string, to: string): number {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
}
export function calculate(input: string, interval: number, warning: number) {
  if (!Number.isInteger(interval) || interval < 1 || !Number.isInteger(warning) || warning < 0) throw new Error('Intervalos inválidos');
  const clinicalDate = addDays(input, interval);
  return { clinicalDate, noticeDate: addDays(clinicalDate, -warning) };
}
export function ageOn(birth: string, today: string): number {
  const [by, bm, bd] = birth.split('-').map(Number); const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}
export type Semaforo = 'VERDE' | 'AMARILLO' | 'ROJO';
/** El semáforo indica tiempo, no gravedad clínica (RF-09). */
export function trafficLight(clinicalDate: string, warningDays: number, today: string): Semaforo {
  const days = diffDays(today, clinicalDate);
  return days < 0 ? 'ROJO' : days <= warningDays ? 'AMARILLO' : 'VERDE';
}
