export const ROLES = { OBSTETRA: 'OBSTETRA', ENFERMERIA: 'ENFERMERIA', ADMIN_TECNICO: 'ADMIN_TECNICO' } as const;
export type Rol = (typeof ROLES)[keyof typeof ROLES];
/** Roles que dan acceso a datos clínicos (RN-14). */
export const ROLES_CLINICOS: readonly Rol[] = [ROLES.OBSTETRA, ROLES.ENFERMERIA];
export const esRolClinico = (rol: unknown): rol is Rol => ROLES_CLINICOS.includes(rol as Rol);

export const COOKIE_ACCESO = 'maternia_at';
export const COOKIE_REFRESCO = 'maternia_rt';
export const JWT_ISSUER = 'maternia-identidad';
export const JWT_AUDIENCE = 'maternia';
export const INTERNAL_AUDIENCE = 'maternia-interno';

export interface UsuarioToken { id: string; nombre: string; rol: Rol }
