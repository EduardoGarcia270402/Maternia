import { formulaProblem, fumProblem, gestationWeeks, probableDeliveryDate } from './obstetrico';

describe('fórmula obstétrica (RN-10)', () => {
  const f = (gestas: number, partos: number, cesareas: number, abortos: number) => ({ gestas, partos, cesareas, abortos });
  it.each([[f(0, 0, 0, 0), false], [f(3, 1, 1, 1), false], [f(2, 1, 0, 0), true], [f(1, 0, 0, 0), true]])('acepta %j (embarazo actual: %s)', (x, emb) => expect(formulaProblem(x, emb)).toBeNull());
  it('rechaza más partos, cesáreas y abortos que gestas', () => {
    expect(formulaProblem(f(2, 2, 1, 0), false)).toMatch(/gestas/);
    expect(formulaProblem(f(2, 2, 0, 0), true)).toMatch(/anteriores al embarazo actual/);
  });
  it('un embarazo actual exige al menos una gesta', () => expect(formulaProblem(f(0, 0, 0, 0), true)).toMatch(/al menos 1/));
  it('rechaza valores fuera de rango o no enteros', () => { expect(formulaProblem(f(21, 0, 0, 0), false)).toMatch(/entre 0 y 20/); expect(formulaProblem(f(1, -1, 0, 0), false)).toBeDefined(); expect(formulaProblem(f(1.5, 0, 0, 0), false)).toBeDefined(); });
});
describe('FUM y gestación', () => {
  it('rechaza FUM futura o de más de 45 semanas', () => {
    expect(fumProblem('2027-06-20', '2027-06-15')).toMatch(/futura/);
    expect(fumProblem('2026-06-01', '2027-06-15')).toMatch(/45 semanas/);
    expect(fumProblem('2027-04-01', '2027-06-15')).toBeNull();
    expect(fumProblem('2027-06-15', '2027-06-15')).toBeNull();
  });
  it('calcula semanas y días completos', () => {
    expect(gestationWeeks('2027-01-01', '2027-03-10')).toEqual({ semanas: 9, dias: 5 });
    expect(gestationWeeks('2027-01-01', '2027-01-01')).toEqual({ semanas: 0, dias: 0 });
    expect(gestationWeeks('2027-02-01', '2027-01-01')).toEqual({ semanas: 0, dias: 0 });
  });
  it('la fecha probable de parto suma 280 días (Naegele)', () => expect(probableDeliveryDate('2027-01-01')).toBe('2027-10-08'));
});
