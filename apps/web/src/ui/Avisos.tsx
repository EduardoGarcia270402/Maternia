import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type Tipo = 'ok' | 'error' | 'info';
interface Aviso { id: number; t: number; tipo: Tipo; texto: string }
const Ctx = createContext<(texto: string, tipo?: Tipo) => void>(() => undefined);
export const useAviso = () => useContext(Ctx);

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const cerrar = (id: number) => setAvisos(a => a.filter(x => x.id !== id));
  useEffect(() => { // Al cambiar de pantalla se descartan los avisos viejos, pero no el que acaba de confirmar la acción que provocó el cambio.
    const limpiar = () => setAvisos(a => a.filter(x => Date.now() - x.t < 2500)); window.addEventListener('maternia:limpiar-avisos', limpiar); return () => window.removeEventListener('maternia:limpiar-avisos', limpiar); }, []);
  const mostrar = useCallback((texto: string, tipo: Tipo = 'ok') => {
    const id = Date.now() + Math.random();
    setAvisos(a => [...a.slice(-2), { id, t: Date.now(), tipo, texto }]);
    if (tipo !== 'error') setTimeout(() => cerrar(id), 6000);
  }, []);
  const Icono = { ok: CheckCircle2, error: AlertCircle, info: Info };
  return <Ctx.Provider value={mostrar}>{children}
    <div className="avisos" role="region" aria-label="Avisos">
      {avisos.map(a => { const I = Icono[a.tipo]; return (
        <div key={a.id} className={'aviso aviso-' + a.tipo} role={a.tipo === 'error' ? 'alert' : 'status'}>
          <I size={20} aria-hidden="true" /><span>{a.texto}</span>
          <button type="button" className="icono" aria-label="Cerrar aviso" onClick={() => cerrar(a.id)}><X size={16} /></button>
        </div>); })}
    </div></Ctx.Provider>;
}
