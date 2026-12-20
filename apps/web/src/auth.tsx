import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Rol } from '@maternia/shared';
import { api, SESION_EXPIRADA } from './api';

export interface Usuario { id: string; nombre: string; correo: string; rol: Rol }
interface Contexto { usuario: Usuario | null; cargando: boolean; iniciarSesion: (correo: string, contrasena: string) => Promise<Usuario>; cerrarSesion: () => Promise<void> }
const AuthContext = createContext<Contexto | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  useEffect(() => {
    api<Usuario>('identidad', '/auth/me').then(setUsuario).catch(() => setUsuario(null)).finally(() => setCargando(false));
    const expirada = () => setUsuario(null);
    window.addEventListener(SESION_EXPIRADA, expirada);
    return () => window.removeEventListener(SESION_EXPIRADA, expirada);
  }, []);
  const iniciarSesion = useCallback(async (correo: string, contrasena: string) => {
    const u = await api<Usuario>('identidad', '/auth/login', { cuerpo: { correo, contrasena } });
    setUsuario(u); return u;
  }, []);
  const cerrarSesion = useCallback(async () => { await api('identidad', '/auth/logout', { cuerpo: {} }).catch(() => undefined); setUsuario(null); }, []);
  const valor = useMemo(() => ({ usuario, cargando, iniciarSesion, cerrarSesion }), [usuario, cargando, iniciarSesion, cerrarSesion]);
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return c;
}
