import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, mensajeDe, SESION_EXPIRADA } from './api';

const respuesta = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } });

describe('api', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset(); });
  afterEach(() => vi.unstubAllGlobals());

  it('llama al servicio por el gateway con cookies del mismo origen', async () => {
    fetchMock.mockResolvedValue(respuesta(200, { ok: 1 }));
    expect(await api('clinico', '/pacientes')).toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledWith('/api/clinico/pacientes', expect.objectContaining({ method: 'GET', credentials: 'same-origin' }));
  });
  it('envía JSON con POST cuando hay cuerpo', async () => {
    fetchMock.mockResolvedValue(respuesta(200, {}));
    await api('identidad', '/auth/login', { cuerpo: { a: 1 } });
    const [, init] = fetchMock.mock.calls[0];
    expect(init).toMatchObject({ method: 'POST', body: '{"a":1}', headers: { 'Content-Type': 'application/json' } });
  });
  it('convierte los errores del servidor en ApiError con su mensaje en español', async () => {
    fetchMock.mockResolvedValue(respuesta(400, { message: 'La cédula no es válida' }));
    await expect(api('clinico', '/pacientes', { cuerpo: {} })).rejects.toMatchObject({ status: 400, message: 'La cédula no es válida' });
  });
  it('usa un mensaje genérico si el servidor no devuelve uno', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 502 }));
    await expect(api('clinico', '/x')).rejects.toThrow('No se pudo completar la operación');
  });
  it('explica la falta de conexión', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed'));
    const e = await api('clinico', '/x').catch(x => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(0);
    expect(e.message).toContain('No hay conexión');
  });
  it('renueva la sesión una sola vez cuando el acceso venció y reintenta', async () => {
    fetchMock.mockResolvedValueOnce(respuesta(401, { message: 'vencida' })).mockResolvedValueOnce(respuesta(200, {})).mockResolvedValueOnce(respuesta(200, { dato: 1 }));
    expect(await api('clinico', '/pacientes')).toEqual({ dato: 1 });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/identidad/auth/refresh');
  });
  it('varias llamadas simultáneas comparten una única renovación', async () => {
    let refrescos = 0;
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/refresh')) { refrescos++; return respuesta(200, {}); }
      return fetchMock.mock.calls.filter(c => c[0] === url).length <= 2 ? respuesta(401, {}) : respuesta(200, { ok: 1 });
    });
    await Promise.all([api('clinico', '/a'), api('clinico', '/a')]);
    expect(refrescos).toBe(1);
  });
  it('si no se puede renovar avisa que la sesión expiró', async () => {
    const aviso = vi.fn(); window.addEventListener(SESION_EXPIRADA, aviso);
    fetchMock.mockResolvedValue(respuesta(401, { message: 'Inicia sesión' }));
    await expect(api('clinico', '/pacientes')).rejects.toMatchObject({ status: 401 });
    expect(aviso).toHaveBeenCalled();
    window.removeEventListener(SESION_EXPIRADA, aviso);
  });
  it('no intenta renovar sobre las rutas de autenticación', async () => {
    fetchMock.mockResolvedValue(respuesta(401, { message: 'Correo o contraseña incorrectos' }));
    await expect(api('identidad', '/auth/login', { cuerpo: {} })).rejects.toThrow('Correo o contraseña incorrectos');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('mensajeDe tolera valores que no son errores', () => {
    expect(mensajeDe(new Error('x'))).toBe('x');
    expect(mensajeDe('algo')).toBe('No se pudo completar la operación');
  });
});
