import { CodigoService } from './codigo.service';

describe('CodigoService', () => {
  const svc = new CodigoService();
  it('genera siempre seis dígitos', () => {
    for (let i = 0; i < 200; i++) expect(svc.generar()).toMatch(/^\d{6}$/);
  });
  it('resume con HMAC-SHA-256 (64 hex) y no guarda el código', () => {
    const r = svc.resumir('123456');
    expect(r).toMatch(/^[a-f0-9]{64}$/);
    expect(r).not.toContain('123456');
  });
  it('acepta el código correcto', () => expect(svc.validar('123456', svc.resumir('123456'))).toBe(true));
  it('rechaza un código distinto', () => expect(svc.validar('654321', svc.resumir('123456'))).toBe(false));
  it.each(['12345', '1234567', 'abcdef', '', null, undefined, 123456])('rechaza formato inválido %p', v => {
    expect(svc.validar(v as any, svc.resumir('123456'))).toBe(false);
  });
  it('rechaza un resumen con formato inválido', () => expect(svc.validar('123456', 'xyz')).toBe(false));
  it('exige OTP_PEPPER', () => {
    const previo = process.env.OTP_PEPPER; delete process.env.OTP_PEPPER;
    expect(() => svc.resumir('123456')).toThrow('OTP_PEPPER');
    process.env.OTP_PEPPER = previo;
  });
});
