export function validEcuadorId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{10}$/.test(value)) return false;
  const province = Number(value.slice(0, 2));
  if (province < 1 || province > 24 || Number(value[2]) > 5) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) { let n = Number(value[i]) * (i % 2 === 0 ? 2 : 1); if (n > 9) n -= 9; sum += n; }
  return (10 - (sum % 10)) % 10 === Number(value[9]);
}

export function validEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value);
}

/** El correo debe pertenecer al dominio institucional configurado (por ejemplo `maternia.test`). */
export function emailInDomain(email: string, domain: string): boolean {
  const d = domain.trim().toLowerCase().replace(/^@/, '');
  return !!d && email.toLowerCase().endsWith('@' + d);
}

export function passwordProblem(value: unknown): string | null {
  if (typeof value !== 'string' || value.length < 12) return 'La contraseña debe tener al menos 12 caracteres';
  if (value.length > 128) return 'La contraseña es demasiado larga';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'La contraseña debe combinar letras y números';
  return null;
}

export type TipoDocumento = 'CEDULA' | 'PASAPORTE';
export function documentProblem(tipo: TipoDocumento, numero: unknown): string | null {
  if (typeof numero !== 'string') return 'Ingresa el número de documento';
  if (tipo === 'CEDULA') return validEcuadorId(numero) ? null : 'La cédula no es válida (10 dígitos, dígito verificador)';
  return /^[A-Za-z0-9]{6,12}$/.test(numero) ? null : 'El pasaporte debe tener entre 6 y 12 letras o números';
}

export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
