import { describe, expect, it } from 'vitest';
import { hayErrores, validarActivacion, validarAntecedentes, validarIdentificacion } from './validaciones';

const hoy = '2027-06-15';
const ident = { tipoDocumento: 'CEDULA' as const, documento: '1713175071', nombres: 'Ana', apellidos: 'Mena', fechaNacimiento: '1996-04-12', telefono: '' };
const ant = { motivoIngreso: 'EMBARAZO' as const, gestas: '2', partos: '1', cesareas: '0', abortos: '0', fum: '2027-04-20', grupoSanguineo: '', personales: [], familiares: [], alergias: 'Ninguna conocida', observaciones: '' };

describe('validarIdentificacion', () => {
  it('acepta datos correctos', () => expect(hayErrores(validarIdentificacion(ident, hoy))).toBe(false));
  it('rechaza una cédula con dígito verificador incorrecto', () => expect(validarIdentificacion({ ...ident, documento: '1713175072' }, hoy).documento).toMatch(/cédula/));
  it('valida pasaporte', () => { expect(validarIdentificacion({ ...ident, tipoDocumento: 'PASAPORTE', documento: 'AB' }, hoy).documento).toBeDefined(); expect(validarIdentificacion({ ...ident, tipoDocumento: 'PASAPORTE', documento: 'AB123456' }, hoy).documento).toBeUndefined(); });
  it('exige nombres y apellidos', () => { const e = validarIdentificacion({ ...ident, nombres: ' ', apellidos: 'M' }, hoy); expect(e.nombres).toBeDefined(); expect(e.apellidos).toBeDefined(); });
  it.each([['', 'Ingresa'], ['2027-12-01', 'futura'], ['2020-01-01', 'entre 10 y 60'], ['1950-01-01', 'entre 10 y 60']])('fecha de nacimiento %s', (f, texto) => expect(validarIdentificacion({ ...ident, fechaNacimiento: f }, hoy).fechaNacimiento).toContain(texto));
  it('valida el teléfono solo si se escribe', () => { expect(validarIdentificacion({ ...ident, telefono: 'abc' }, hoy).telefono).toBeDefined(); expect(validarIdentificacion({ ...ident, telefono: '0999999999' }, hoy).telefono).toBeUndefined(); });
});

describe('validarAntecedentes', () => {
  it('acepta un ingreso por embarazo correcto', () => expect(hayErrores(validarAntecedentes(ant, hoy))).toBe(false));
  it('exige el motivo de ingreso', () => expect(validarAntecedentes({ ...ant, motivoIngreso: '' }, hoy).motivoIngreso).toBeDefined());
  it('rechaza partos que superan las gestas anteriores', () => expect(validarAntecedentes({ ...ant, gestas: '1', partos: '1' }, hoy).gestas).toMatch(/gestas anteriores/));
  it('en planificación el máximo son las gestas completas', () => expect(hayErrores(validarAntecedentes({ ...ant, motivoIngreso: 'PLANIFICACION', gestas: '1', partos: '1', fum: '' }, hoy))).toBe(false));
  it('exige números en la fórmula', () => expect(validarAntecedentes({ ...ant, partos: '' }, hoy).partos).toBeDefined());
  it('exige la FUM válida en embarazo', () => {
    expect(validarAntecedentes({ ...ant, fum: '' }, hoy).fum).toBeDefined();
    expect(validarAntecedentes({ ...ant, fum: '2027-07-01' }, hoy).fum).toMatch(/futura/);
    expect(validarAntecedentes({ ...ant, fum: '2026-01-01' }, hoy).fum).toMatch(/45 semanas/);
  });
  it('exige indicar alergias', () => expect(validarAntecedentes({ ...ant, alergias: '' }, hoy).alergias).toBeDefined());
});

describe('validarActivacion', () => {
  it('acepta código de 6 dígitos y contraseña fuerte repetida', () => expect(hayErrores(validarActivacion('123456', 'Clave-Segura-2026', 'Clave-Segura-2026'))).toBe(false));
  it('rechaza código incompleto, contraseña débil y repetición distinta', () => {
    expect(validarActivacion('123', 'Clave-Segura-2026', 'Clave-Segura-2026').codigo).toBeDefined();
    expect(validarActivacion('123456', 'corta', 'corta').contrasena).toMatch(/12 caracteres/);
    expect(validarActivacion('123456', 'Clave-Segura-2026', 'Otra-Clave-2026x').repetida).toMatch(/no coinciden/);
  });
});
