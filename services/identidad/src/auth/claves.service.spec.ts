import { generateKeyPairSync } from 'node:crypto';
import { ClavesService } from './claves.service';

describe('ClavesService', () => {
  const previo = { ...process.env };
  afterEach(() => { process.env = { ...previo }; });

  it('genera una clave temporal fuera de producción', () => {
    delete process.env.JWT_PRIVATE_KEY; process.env.NODE_ENV = 'test';
    const c = new ClavesService();
    expect(c.kid).toMatch(/^[a-f0-9]{16}$/);
    expect(c.jwks().keys[0]).toMatchObject({ kty: 'RSA', alg: 'RS256', use: 'sig', kid: c.kid });
  });
  it('usa la clave configurada y no expone la parte privada en el JWKS', () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    process.env.JWT_PRIVATE_KEY = Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }) as string).toString('base64');
    const c = new ClavesService();
    expect(c.jwks().keys[0]).not.toHaveProperty('d');
  });
  it('exige la clave en producción', () => {
    delete process.env.JWT_PRIVATE_KEY; process.env.NODE_ENV = 'production';
    expect(() => new ClavesService()).toThrow('JWT_PRIVATE_KEY');
  });
});
