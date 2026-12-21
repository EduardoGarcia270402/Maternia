import { ButtonHTMLAttributes, forwardRef, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, useEffect, useId, useRef } from 'react';
import { Loader2, X } from 'lucide-react';

export function Boton({ variante = 'primario', cargando, children, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'peligro' | 'enlace'; cargando?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || cargando} aria-busy={cargando || undefined} className={`btn btn-${variante} ${className}`}>
    {cargando && <Loader2 size={16} className="girar" aria-hidden="true" />}{children}</button>;
}

interface CampoBase { etiqueta: string; ayuda?: string; error?: string; opcional?: boolean }
function Envoltorio({ id, etiqueta, ayuda, error, opcional, children }: CampoBase & { id: string; children: ReactNode }) {
  return <div className={'campo' + (error ? ' con-error' : '')}>
    <label htmlFor={id}>{etiqueta}{opcional ? <span className="opcional"> (opcional)</span> : <span className="req" aria-hidden="true"> *</span>}</label>
    {children}
    {ayuda && !error && <p className="ayuda" id={id + '-ayuda'}>{ayuda}</p>}
    {error && <p className="error-texto" id={id + '-error'} role="alert">{error}</p>}
  </div>;
}
const descrito = (id: string, c: CampoBase) => ({ 'aria-invalid': c.error ? true : undefined, 'aria-describedby': c.error ? id + '-error' : c.ayuda ? id + '-ayuda' : undefined, 'aria-required': c.opcional ? undefined : true });

export const Campo = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & CampoBase>(function Campo({ etiqueta, ayuda, error, opcional, ...p }, ref) {
  const id = useId();
  return <Envoltorio id={id} {...{ etiqueta, ayuda, error, opcional }}><input ref={ref} id={id} {...descrito(id, { etiqueta, ayuda, error, opcional })} {...p} /></Envoltorio>;
});
export function AreaTexto({ etiqueta, ayuda, error, opcional, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & CampoBase) {
  const id = useId();
  return <Envoltorio id={id} {...{ etiqueta, ayuda, error, opcional }}><textarea id={id} rows={4} {...descrito(id, { etiqueta, ayuda, error, opcional })} {...p} /></Envoltorio>;
}
export interface Opcion { valor: string; texto: string }
export function Selector({ etiqueta, ayuda, error, opcional, opciones, marcador = 'Selecciona una opción', ...p }: SelectHTMLAttributes<HTMLSelectElement> & CampoBase & { opciones: Opcion[]; marcador?: string }) {
  const id = useId();
  return <Envoltorio id={id} {...{ etiqueta, ayuda, error, opcional }}>
    <select id={id} {...descrito(id, { etiqueta, ayuda, error, opcional })} {...p}><option value="">{marcador}</option>{opciones.map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}</select></Envoltorio>;
}
export function Casilla({ etiqueta, ayuda, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { etiqueta: ReactNode; ayuda?: string }) {
  const id = useId();
  return <div className="casilla"><input id={id} type="checkbox" aria-describedby={ayuda ? id + '-a' : undefined} {...p} /><label htmlFor={id}>{etiqueta}{ayuda && <small id={id + '-a'}>{ayuda}</small>}</label></div>;
}
export function GrupoCasillas({ leyenda, opciones, seleccion, cambiar, ayuda }: { leyenda: string; opciones: { codigo: string; etiqueta: string }[]; seleccion: string[]; cambiar: (s: string[]) => void; ayuda?: string }) {
  return <fieldset className="grupo"><legend>{leyenda}</legend>{ayuda && <p className="ayuda">{ayuda}</p>}
    <div className="rejilla-casillas">{opciones.map(o => <Casilla key={o.codigo} etiqueta={o.etiqueta} checked={seleccion.includes(o.codigo)} onChange={e => cambiar(e.target.checked ? [...seleccion, o.codigo] : seleccion.filter(x => x !== o.codigo))} />)}</div></fieldset>;
}

export function Tarjeta({ titulo, acciones, children, className = '', icono }: { titulo?: ReactNode; acciones?: ReactNode; children: ReactNode; className?: string; icono?: ReactNode }) {
  return <section className={'tarjeta ' + className}>{(titulo || acciones) && <header className="tarjeta-cabecera"><h2>{icono}{titulo}</h2>{acciones && <div className="acciones">{acciones}</div>}</header>}{children}</section>;
}
export function Etiqueta({ tono = 'neutro', children, icono }: { tono?: 'neutro' | 'ok' | 'aviso' | 'peligro' | 'info' | 'rosa'; children: ReactNode; icono?: ReactNode }) {
  return <span className={'etiqueta etiqueta-' + tono}>{icono}{children}</span>;
}
export function Vacio({ titulo, texto, accion }: { titulo: string; texto?: string; accion?: ReactNode }) {
  return <div className="vacio"><strong>{titulo}</strong>{texto && <p>{texto}</p>}{accion}</div>;
}
export function Cargando({ texto = 'Cargando…' }: { texto?: string }) { return <p className="cargando" role="status"><Loader2 size={18} className="girar" aria-hidden="true" /> {texto}</p>; }
export function Alerta({ tono = 'info', children, titulo }: { tono?: 'info' | 'aviso' | 'peligro' | 'ok'; children: ReactNode; titulo?: string }) {
  return <div className={'alerta alerta-' + tono} role={tono === 'peligro' ? 'alert' : undefined}>{titulo && <strong>{titulo}</strong>}<div>{children}</div></div>;
}
export function Encabezado({ titulo, descripcion, acciones, migas }: { titulo: string; descripcion?: string; acciones?: ReactNode; migas?: ReactNode }) {
  return <div className="encabezado">{migas}<div className="encabezado-fila"><div><h1>{titulo}</h1>{descripcion && <p>{descripcion}</p>}</div>{acciones && <div className="acciones">{acciones}</div>}</div></div>;
}

/** Diálogo accesible sobre <dialog>: foco atrapado por el navegador, Escape cierra y el fondo queda inerte. */
export function Dialogo({ abierto, titulo, cerrar, children, pie, ancho }: { abierto: boolean; titulo: string; cerrar: () => void; children: ReactNode; pie?: ReactNode; ancho?: 'normal' | 'ancho' }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const origen = useRef<Element | null>(null);
  useEffect(() => {
    if (abierto) origen.current = document.activeElement;
    return () => { if (abierto && origen.current instanceof HTMLElement && origen.current.isConnected) origen.current.focus(); };
  }, [abierto]);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (abierto && !d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    if (!abierto && d.open) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); }
  }, [abierto]);
  if (!abierto) return null;
  return <dialog ref={ref} className={'dialogo ' + (ancho === 'ancho' ? 'ancho' : '')} aria-labelledby={id} onCancel={e => { e.preventDefault(); cerrar(); }} onClick={e => { if (e.target === ref.current) cerrar(); }}>
    <div className="dialogo-cuerpo"><header><h2 id={id}>{titulo}</h2><button type="button" className="icono" aria-label="Cerrar" onClick={cerrar}><X size={18} /></button></header>
      <div className="dialogo-contenido">{children}</div>{pie && <footer>{pie}</footer>}</div></dialog>;
}
export function Confirmar({ abierto, titulo, texto, textoConfirmar = 'Confirmar', peligro, cargando, alConfirmar, cerrar }: { abierto: boolean; titulo: string; texto: ReactNode; textoConfirmar?: string; peligro?: boolean; cargando?: boolean; alConfirmar: () => void; cerrar: () => void }) {
  return <Dialogo abierto={abierto} titulo={titulo} cerrar={cerrar} pie={<><Boton variante="secundario" onClick={cerrar}>Cancelar</Boton><Boton variante={peligro ? 'peligro' : 'primario'} cargando={cargando} onClick={alConfirmar}>{textoConfirmar}</Boton></>}><div>{texto}</div></Dialogo>;
}
export function Pasos({ pasos, actual }: { pasos: string[]; actual: number }) {
  return <ol className="pasos" aria-label="Progreso del registro">{pasos.map((p, i) => <li key={p} aria-current={i === actual ? 'step' : undefined} className={i < actual ? 'hecho' : i === actual ? 'actual' : ''}><span className="paso-n" aria-hidden="true">{i < actual ? '✓' : i + 1}</span><span>{p}</span></li>)}</ol>;
}
export function Avatar({ nombre, foto, tamano = 40 }: { nombre: string; foto?: string | null; tamano?: number }) {
  const ini = nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('');
  return <span className="avatar" style={{ width: tamano, height: tamano, fontSize: tamano * 0.36 }} aria-hidden={foto ? undefined : true}>{foto ? <img src={foto} alt={'Foto de ' + nombre} /> : ini}</span>;
}
