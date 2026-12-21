/** Sustituye al cliente de Prisma con funciones simuladas (Laboratorio 02: pruebas sin base de datos). */
export function crearPrismaMock(): any {
  const cache: Record<string, any> = {};
  const prisma: any = new Proxy(cache, {
    get(t, p: string | symbol) {
      if (typeof p !== 'string' || p === 'then' || p === 'asymmetricMatch' || p === 'toJSON') return undefined;
      if (p === '$transaction') return (t[p] ??= jest.fn(async (a: any) => (typeof a === 'function' ? a(prisma) : Promise.all(a))));
      if (p.startsWith('$')) return (t[p] ??= jest.fn());
      return (t[p] ??= new Proxy({}, { get: (m: any, f: string) => (f === 'then' ? undefined : (m[f] ??= jest.fn())) }));
    }
  });
  return prisma;
}
export const actor = { id: '11111111-1111-4111-8111-111111111111', nombre: 'Jennifer Soto', rol: 'OBSTETRA' as const };
export const enfermera = { id: '22222222-2222-4222-8222-222222222222', nombre: 'Luz Mora', rol: 'ENFERMERIA' as const };
export const diaIso = (offset: number, desde = new Date()) => new Date(desde.getTime() - 5 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
export const d = (iso: string) => new Date(iso + 'T00:00:00Z');
