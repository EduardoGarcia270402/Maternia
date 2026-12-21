import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createPublicKey, KeyObject } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { INTERNAL_AUDIENCE, JWT_AUDIENCE, JWT_ISSUER, Rol, ROLES, UsuarioToken } from '../roles';

/**
 * Verifica los JWT firmados por Identidad. La clave pública llega por JWT_PUBLIC_KEY (PEM en base64)
 * o se descarga de IDENTIDAD_URL/.well-known/jwks.json y se renueva si aparece un `kid` desconocido.
 */
@Injectable()
export class JwtVerifier {
  private readonly log = new Logger(JwtVerifier.name);
  private keys = new Map<string, KeyObject>();
  private fixed?: KeyObject;
  private lastFetch = 0;

  constructor() {
    const pem = process.env.JWT_PUBLIC_KEY;
    if (pem) this.fixed = createPublicKey(Buffer.from(pem, 'base64').toString('utf8'));
  }

  private async refreshKeys(): Promise<void> {
    if (Date.now() - this.lastFetch < 10_000) return;
    this.lastFetch = Date.now();
    const base = process.env.IDENTIDAD_URL || 'http://localhost:3001/api/identidad';
    try {
      const res = await fetch(base + '/.well-known/jwks.json', { signal: AbortSignal.timeout(4000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const body = (await res.json()) as { keys: (jwt.JwtHeader & Record<string, string>)[] };
      const next = new Map<string, KeyObject>();
      for (const jwk of body.keys) if (jwk.kid) next.set(jwk.kid, createPublicKey({ key: jwk as any, format: 'jwk' }));
      this.keys = next;
    } catch (e) {
      this.log.warn('No se pudieron obtener las claves de Identidad: ' + (e as Error).message);
    }
  }

  async verificar(token: string): Promise<UsuarioToken> {
    const decoded = jwt.decode(token, { complete: true });
    if (!decoded || typeof decoded === 'string') throw new UnauthorizedException('Sesión inválida');
    let key = this.fixed ?? this.keys.get(decoded.header.kid ?? '');
    if (!key) { await this.refreshKeys(); key = this.keys.get(decoded.header.kid ?? ''); }
    if (!key) throw new UnauthorizedException('Sesión inválida');
    try {
      const p = jwt.verify(token, key, { algorithms: ['RS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE }) as jwt.JwtPayload;
      if (!p.sub || !Object.values(ROLES).includes(p.rol as Rol)) throw new Error('claims');
      return { id: p.sub, nombre: String(p.nombre ?? ''), rol: p.rol as Rol };
    } catch {
      throw new UnauthorizedException('La sesión venció. Inicia sesión de nuevo');
    }
  }

  /** Token entre servicios (HS256 con INTERNAL_SECRET). */
  verificarInterno(token: string): string {
    const secret = process.env.INTERNAL_SECRET;
    if (!secret) throw new UnauthorizedException('Servicio no configurado');
    try {
      const p = jwt.verify(token, secret, { algorithms: ['HS256'], audience: INTERNAL_AUDIENCE }) as jwt.JwtPayload;
      return String(p.svc);
    } catch { throw new UnauthorizedException('Token interno inválido'); }
  }
}

export function firmarTokenInterno(servicio: string, secret = process.env.INTERNAL_SECRET): string {
  if (!secret) throw new Error('INTERNAL_SECRET no configurado');
  return jwt.sign({ svc: servicio }, secret, { algorithm: 'HS256', audience: INTERNAL_AUDIENCE, expiresIn: 60 });
}
