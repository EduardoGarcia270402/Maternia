import { Injectable, Logger } from '@nestjs/common';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, KeyObject } from 'node:crypto';

@Injectable()
export class ClavesService {
  private readonly log = new Logger(ClavesService.name);
  readonly privada: KeyObject;
  readonly publica: KeyObject;
  readonly kid: string;
  constructor() {
    const env = process.env.JWT_PRIVATE_KEY;
    if (env) {
      this.privada = createPrivateKey(Buffer.from(env, 'base64').toString('utf8'));
      this.publica = createPublicKey(this.privada);
    } else {
      if (process.env.NODE_ENV === 'production') throw new Error('JWT_PRIVATE_KEY es obligatorio en producción');
      this.log.warn('JWT_PRIVATE_KEY ausente: se genera una clave temporal (las sesiones se pierden al reiniciar).');
      const par = generateKeyPairSync('rsa', { modulusLength: 2048 });
      this.privada = par.privateKey; this.publica = par.publicKey;
    }
    this.kid = createHash('sha256').update(this.publica.export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16);
  }
  jwks() { return { keys: [{ ...this.publica.export({ format: 'jwk' }), kid: this.kid, alg: 'RS256', use: 'sig' }] }; }
}
