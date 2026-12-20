import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from './auth';
import { SESION_EXPIRADA } from './api';
import { renderHook } from '@testing-library/react';
import { useAccion, useCarga } from './hooks';
import { act } from 'react';

const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'Content-Type': 'application/json' } });
function Panel() {
  const { usuario, cargando, iniciarSesion, cerrarSesion } = useAuth();
  if (cargando) return <p>cargando</p>;
  return usuario ? <><p>Hola {usuario.nombre}</p><button onClick={() => void cerrarSesion()}>salir</button></> : <button onClick={() => void iniciarSesion('a@maternia.test', 'x').catch(() => undefined)}>entrar</button>;
}

describe('AuthProvider', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset(); });
  afterEach(() => vi.unstubAllGlobals());

  it('restaura la sesión existente al cargar', async () => {
    fetchMock.mockResolvedValue(json(200, { id: '1', nombre: 'Jennifer Soto', correo: 'j@maternia.test', rol: 'OBSTETRA' }));
    render(<AuthProvider><Panel /></AuthProvider>);
    expect(await screen.findByText('Hola Jennifer Soto')).toBeInTheDocument();
  });
  it('sin sesión muestra el acceso, inicia sesión y la cierra', async () => {
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {})); // /me y el intento de renovar
    render(<AuthProvider><Panel /></AuthProvider>);
    await userEvent.click(await screen.findByText('entrar'));
    fetchMock.mockResolvedValueOnce(json(200, { id: '1', nombre: 'Luz Mora', correo: 'l@maternia.test', rol: 'ENFERMERIA' }));
    await userEvent.click(screen.getByText('entrar'));
    expect(await screen.findByText('Hola Luz Mora')).toBeInTheDocument();
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await userEvent.click(screen.getByText('salir'));
    expect(await screen.findByText('entrar')).toBeInTheDocument();
  });
  it('cierra la sesión local cuando el servidor avisa que expiró', async () => {
    fetchMock.mockResolvedValue(json(200, { id: '1', nombre: 'Luz Mora', correo: 'l@maternia.test', rol: 'ENFERMERIA' }));
    render(<AuthProvider><Panel /></AuthProvider>);
    await screen.findByText('Hola Luz Mora');
    act(() => { window.dispatchEvent(new Event(SESION_EXPIRADA)); });
    expect(await screen.findByText('entrar')).toBeInTheDocument();
  });
  it('useAuth exige el proveedor', () => {
    const e = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useAuth())).toThrow('AuthProvider');
    e.mockRestore();
  });
});

describe('hooks', () => {
  it('useCarga carga, expone el error y recarga', async () => {
    const cargar = vi.fn().mockResolvedValueOnce('uno').mockRejectedValueOnce(new Error('falló')).mockResolvedValueOnce('tres');
    const { result } = renderHook(() => useCarga(cargar, []));
    await waitFor(() => expect(result.current.datos).toBe('uno'));
    await act(async () => { await result.current.recargar(); });
    expect(result.current.error).toBe('falló');
    await act(async () => { await result.current.recargar(); });
    expect(result.current.datos).toBe('tres'); expect(result.current.error).toBe('');
  });
  it('useAccion evita doble envío mientras corre', async () => {
    const { result } = renderHook(() => useAccion());
    let liberar!: () => void;
    let promesa!: Promise<unknown>;
    act(() => { promesa = result.current.correr(() => new Promise<void>(r => { liberar = r; })); });
    await waitFor(() => expect(result.current.ocupado).toBe(true));
    await act(async () => { liberar(); await promesa; });
    expect(result.current.ocupado).toBe(false);
  });
});
