import { describe, expect, it } from 'vitest';
import { camposEtiqueta, enDiasLocal, fecha, fechaHora, hora, hoyIso, iniciales, localAIso, valorLegible } from './format';

describe('format', () => {
  it('formatea fechas de calendario sin correrlas un día por la zona horaria', () => {
    expect(fecha('2027-01-01')).toMatch(/1 ene\.? 2027/);
    expect(fecha('2027-12-31')).toMatch(/31 dic\.? 2027/);
  });
  it('formatea instantes en hora de Ecuador (UTC-5)', () => {
    expect(hora('2027-03-10T15:30:00Z')).toBe('10:30');
    expect(fechaHora('2027-03-10T03:00:00Z')).toMatch(/9 mar\.? 2027, 22:00/);
  });
  it('tolera valores vacíos o inválidos', () => { expect(fecha(null)).toBe('—'); expect(fecha('basura')).toBe('—'); expect(hora(undefined)).toBe('—'); expect(fechaHora('')).toBe('—'); });
  it('iniciales usa las dos primeras palabras', () => { expect(iniciales('ana lucía mena')).toBe('AL'); expect(iniciales('')).toBe(''); });
  it('convierte la hora local de un datetime-local a UTC-5', () => { expect(localAIso('2027-03-10T09:00')).toBe('2027-03-10T14:00:00.000Z'); });
  it('hoyIso y enDiasLocal usan la fecha de Ecuador', () => {
    expect(hoyIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(enDiasLocal(0, '08:30')).toBe(hoyIso() + 'T08:30');
  });
  it('valorLegible presenta listas, fechas y vacíos', () => {
    expect(valorLegible(null)).toBe('—'); expect(valorLegible([])).toBe('Ninguno'); expect(valorLegible(['HTA', 'ASMA'])).toBe('HTA, ASMA');
    expect(valorLegible('2027-01-02')).toMatch(/2 ene/); expect(valorLegible(3)).toBe('3');
  });
  it('tiene etiquetas para los campos corregibles', () => { expect(camposEtiqueta['antecedentes.partos']).toBe('Partos'); });
});
