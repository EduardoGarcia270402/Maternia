export function addDays(date:string, days:number):string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(days)) throw new Error('Fecha o intervalo inválido');
  const d=new Date(date+'T00:00:00Z');
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==date) throw new Error('Fecha inválida');
  d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}
export function calculate(input:string, interval:number, warning:number) {
  if (interval<1 || warning<0) throw new Error('Intervalos inválidos');
  const clinicalDate=addDays(input,interval);
  return {clinicalDate,noticeDate:addDays(clinicalDate,-warning)};
}
