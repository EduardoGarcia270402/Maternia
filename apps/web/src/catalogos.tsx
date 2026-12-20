import { createContext, ReactNode, useContext } from 'react';
import { api } from './api';
import { useCarga } from './hooks';

export type Catalogos = Record<string, { codigo: string; etiqueta: string }[]>;
interface Ctx { catalogos: Catalogos; recargar: () => void }
const C = createContext<Ctx>({ catalogos: {}, recargar: () => undefined });
export const useCatalogos = () => useContext(C);
export const opcionesDe = (c: Catalogos, tipo: string) => (c[tipo] ?? []).map(x => ({ valor: x.codigo, texto: x.etiqueta }));
export const etiquetaDe = (c: Catalogos, tipo: string, codigo?: string | null) => (c[tipo] ?? []).find(x => x.codigo === codigo)?.etiqueta ?? codigo ?? '—';

export function CatalogosProvider({ children }: { children: ReactNode }) {
  const { datos, recargar } = useCarga(() => api<Catalogos>('clinico', '/catalogos'), []);
  return <C.Provider value={{ catalogos: datos ?? {}, recargar }}>{children}</C.Provider>;
}
