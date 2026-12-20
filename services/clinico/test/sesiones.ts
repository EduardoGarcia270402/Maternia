import * as jwt from 'jsonwebtoken';
import { JWT_AUDIENCE, JWT_ISSUER, Rol } from '@maternia/shared';

export function tokenDe(rol: Rol, id = '33333333-3333-4333-8333-333333333333', nombre = 'Prueba ' + rol) {
  return jwt.sign({ nombre, rol }, (globalThis as any).__CLAVE_PRIVADA__, { algorithm: 'RS256', subject: id, issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: 600 });
}
export const cookie = (rol: Rol, id?: string) => ['maternia_at=' + tokenDe(rol, id)];
