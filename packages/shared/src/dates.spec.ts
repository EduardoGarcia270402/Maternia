import { addDays, ageOn, calculate, diffDays, isIsoDate, todayIso, toIso, trafficLight } from './dates';

/**
 * RNF-05 / KPI-03: escenarios de referencia del cálculo de fechas (normales, límite y excepción).
 * Las reglas usadas son de demostración; la obstetra aprueba las reales y sus propios casos.
 */
describe('calculate — escenarios de referencia (RNF-05)', () => {
  const casos: [string, string, number, number, string, string][] = [
    // [descripción, referencia, intervalo, aviso, control esperado, aviso esperado]
    ['normal: embarazo cada 28 días', '2027-01-01', 28, 7, '2027-01-29', '2027-01-22'],
    ['normal: embarazo cada 30 días', '2027-03-10', 30, 7, '2027-04-09', '2027-04-02'],
    ['normal: inyectable mensual', '2027-05-05', 30, 5, '2027-06-04', '2027-05-30'],
    ['normal: inyectable trimestral', '2027-02-01', 90, 10, '2027-05-02', '2027-04-22'],
    ['normal: mitad de mes', '2027-07-15', 28, 7, '2027-08-12', '2027-08-05'],
    ['normal: control semanal', '2027-09-01', 7, 2, '2027-09-08', '2027-09-06'],
    ['normal: sin aviso', '2027-04-20', 14, 0, '2027-05-04', '2027-05-04'],
    ['normal: intervalo largo', '2027-01-10', 180, 14, '2027-07-09', '2027-06-25'],
    ['límite: cruza fin de mes (31 → 28 días)', '2027-01-31', 28, 7, '2027-02-28', '2027-02-21'],
    ['límite: cruza fin de año', '2026-12-20', 28, 7, '2027-01-17', '2027-01-10'],
    ['límite: 31 de diciembre', '2026-12-31', 1, 0, '2027-01-01', '2027-01-01'],
    ['límite: 29 de febrero de año bisiesto', '2028-02-29', 28, 7, '2028-03-28', '2028-03-21'],
    ['límite: febrero de año no bisiesto', '2027-02-28', 1, 0, '2027-03-01', '2027-03-01'],
    ['límite: cruza el 28/29 de febrero bisiesto', '2028-02-01', 30, 5, '2028-03-02', '2028-02-26'],
    ['límite: aviso igual al intervalo', '2027-06-01', 10, 10, '2027-06-11', '2027-06-01'],
    ['límite: intervalo mínimo de 1 día', '2027-06-30', 1, 1, '2027-07-01', '2027-06-30'],
    ['límite: 365 días', '2027-01-01', 365, 30, '2028-01-01', '2027-12-02'],
    ['límite: aviso que cruza de mes hacia atrás', '2027-03-05', 10, 12, '2027-03-15', '2027-03-03'],
    ['normal: inicio de año', '2027-01-01', 90, 10, '2027-04-01', '2027-03-22'],
    ['normal: control a 6 semanas', '2027-08-20', 42, 7, '2027-10-01', '2027-09-24'],
    ['normal: 21 días', '2027-11-11', 21, 3, '2027-12-02', '2027-11-29'],
    ['límite: cruza 2027→2028 con 90 días', '2027-11-15', 90, 10, '2028-02-13', '2028-02-03']
  ];
  it.each(casos)('%s', (_n, ref, intervalo, aviso, control, avisoFecha) => {
    expect(calculate(ref, intervalo, aviso)).toEqual({ clinicalDate: control, noticeDate: avisoFecha });
  });
  it('hay al menos 20 escenarios de referencia', () => expect(casos.length).toBeGreaterThanOrEqual(20));

  it.each([
    ['intervalo cero', '2027-01-01', 0, 0], ['intervalo negativo', '2027-01-01', -5, 0], ['aviso negativo', '2027-01-01', 28, -1],
    ['intervalo con decimales', '2027-01-01', 2.5, 0], ['fecha inexistente (31 de febrero)', '2027-02-31', 28, 7], ['fecha con formato inválido', '01/01/2027', 28, 7]
  ])('excepción: %s no genera fecha', (_n, ref, intervalo, aviso) => {
    expect(() => calculate(ref, intervalo, aviso)).toThrow();
  });
});

describe('utilidades de fecha', () => {
  it('isIsoDate valida el formato y la existencia del día', () => {
    expect(isIsoDate('2028-02-29')).toBe(true); expect(isIsoDate('2027-02-29')).toBe(false); expect(isIsoDate('2027-13-01')).toBe(false); expect(isIsoDate(20270101)).toBe(false);
  });
  it('addDays suma y resta, y rechaza argumentos inválidos', () => {
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28'); expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(() => addDays('x', 1)).toThrow(); expect(() => addDays('2027-01-01', 1.5)).toThrow();
  });
  it('diffDays cuenta días de calendario', () => { expect(diffDays('2027-01-01', '2027-03-01')).toBe(59); expect(diffDays('2027-03-01', '2027-01-01')).toBe(-59); });
  it('todayIso usa la hora de Ecuador (UTC-5)', () => {
    expect(todayIso(new Date('2027-01-01T03:00:00Z'))).toBe('2026-12-31');
    expect(todayIso(new Date('2027-01-01T05:00:00Z'))).toBe('2027-01-01');
    expect(toIso(new Date('2027-06-15T23:59:59Z'))).toBe('2027-06-15');
  });
  it('ageOn respeta el cumpleaños', () => { expect(ageOn('1996-04-12', '2027-04-11')).toBe(30); expect(ageOn('1996-04-12', '2027-04-12')).toBe(31); expect(ageOn('1996-04-12', '2027-03-01')).toBe(30); });
  it('el semáforo indica tiempo: vencido, próximo y al día (RF-09)', () => {
    expect(trafficLight('2027-01-09', 5, '2027-01-10')).toBe('ROJO');
    expect(trafficLight('2027-01-10', 5, '2027-01-10')).toBe('AMARILLO');
    expect(trafficLight('2027-01-15', 5, '2027-01-10')).toBe('AMARILLO');
    expect(trafficLight('2027-01-16', 5, '2027-01-10')).toBe('VERDE');
  });
});
