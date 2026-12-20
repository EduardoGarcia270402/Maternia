export type Servicio = 'identidad' | 'clinico' | 'comunicaciones';
export class ApiError extends Error {
  constructor(public status: number, message: string, public datos: any = null) { super(message); this.name = 'ApiError'; }
}
export const SESION_EXPIRADA = 'maternia:sesion-expirada';

let refrescando: Promise<boolean> | null = null;
function refrescar(): Promise<boolean> {
  refrescando ??= fetch('/api/identidad/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    .then(r => r.ok).catch(() => false).finally(() => { refrescando = null; });
  return refrescando;
}

/** Llama a un microservicio por el gateway. Si el acceso venció, renueva la sesión una vez y reintenta. */
export async function api<T = any>(servicio: Servicio, ruta: string, opciones: { metodo?: string; cuerpo?: unknown } = {}): Promise<T> {
  const ejecutar = () => fetch(`/api/${servicio}${ruta}`, {
    method: opciones.metodo ?? (opciones.cuerpo !== undefined ? 'POST' : 'GET'), credentials: 'same-origin',
    headers: opciones.cuerpo !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opciones.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined
  });
  let res: Response;
  try { res = await ejecutar(); } catch { throw new ApiError(0, 'No hay conexión con el servidor. Revisa tu red e intenta de nuevo.'); }
  if (res.status === 401 && !ruta.startsWith('/auth/')) {
    if (await refrescar()) res = await ejecutar();
    else window.dispatchEvent(new Event(SESION_EXPIRADA));
  }
  const datos = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, datos && typeof datos.message === 'string' ? datos.message : 'No se pudo completar la operación', datos);
  return datos as T;
}
export const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo completar la operación');
