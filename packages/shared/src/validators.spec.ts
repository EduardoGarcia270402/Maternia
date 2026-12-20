import { documentProblem, emailInDomain, normalizeText, passwordProblem, validEcuadorId, validEmail } from './validators';

describe('validEcuadorId', () => {
  it.each(['1713175071', '1710034065', '1104680135'])('acepta la cédula %s', c => expect(validEcuadorId(c)).toBe(true));
  it.each([['dígito verificador incorrecto', '1713175072'], ['provincia 25', '2513175071'], ['tercer dígito 6', '1763175071'], ['longitud', '171317507'], ['letras', '17131750a1'], ['número', 1713175071]])('rechaza %s', (_n, c) => expect(validEcuadorId(c)).toBe(false));
});
describe('validEmail y emailInDomain', () => {
  it('valida el formato', () => { expect(validEmail('ana@maternia.test')).toBe(true); expect(validEmail('ana@')).toBe(false); expect(validEmail('a b@x.com')).toBe(false); expect(validEmail('a@x'.padEnd(300, 'x') + '.com')).toBe(false); expect(validEmail(5)).toBe(false); });
  it('acepta solo el dominio institucional', () => {
    expect(emailInDomain('Ana@Maternia.test', 'maternia.test')).toBe(true);
    expect(emailInDomain('ana@maternia.test', '@maternia.test')).toBe(true);
    expect(emailInDomain('ana@gmail.com', 'maternia.test')).toBe(false);
    expect(emailInDomain('ana@evil-maternia.test', 'maternia.test')).toBe(false);
    expect(emailInDomain('ana@maternia.test', '')).toBe(false);
  });
});
describe('passwordProblem', () => {
  it('exige 12 caracteres con letras y números', () => {
    expect(passwordProblem('Clave-Segura-2026')).toBeNull();
    expect(passwordProblem('corta1')).toMatch(/12/); expect(passwordProblem('soloLetrasAquiii')).toMatch(/letras y números/); expect(passwordProblem('123456789012')).toMatch(/letras y números/);
    expect(passwordProblem('a1'.repeat(70))).toMatch(/larga/); expect(passwordProblem(undefined)).toMatch(/12/);
  });
});
describe('documentProblem y normalizeText', () => {
  it('valida cédula y pasaporte', () => {
    expect(documentProblem('CEDULA', '1713175071')).toBeNull(); expect(documentProblem('CEDULA', '1')).toMatch(/cédula/);
    expect(documentProblem('PASAPORTE', 'AB123456')).toBeNull(); expect(documentProblem('PASAPORTE', 'x')).toMatch(/pasaporte/); expect(documentProblem('PASAPORTE', undefined)).toMatch(/Ingresa/);
  });
  it('normaliza tildes, mayúsculas y espacios para buscar', () => expect(normalizeText('  María   JOSÉ  Núñez ')).toBe('maria jose nunez'));
});
