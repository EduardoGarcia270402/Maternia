import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { mensajeDe } from './api';

export function useCarga<T>(cargar: () => Promise<T>, deps: DependencyList) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const version = useRef(0);
  const ejecutar = useCallback(async () => {
    const mia = ++version.current;
    setCargando(true); setError('');
    try { const d = await cargar(); if (mia === version.current) setDatos(d); }
    catch (e) { if (mia === version.current) setError(mensajeDe(e)); }
    finally { if (mia === version.current) setCargando(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { void ejecutar(); }, [ejecutar]);
  return { datos, error, cargando, recargar: ejecutar, fijar: setDatos };
}

/** Evita doble envío y centraliza el estado «guardando». */
export function useAccion() {
  const [ocupado, setOcupado] = useState(false);
  const correr = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setOcupado(true);
    try { return await fn(); } finally { setOcupado(false); }
  }, []);
  return { ocupado, correr };
}
