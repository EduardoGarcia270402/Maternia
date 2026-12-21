import { useState } from 'react';
import { CheckCircle2, Plus, Trash2, XCircle } from 'lucide-react';
import { etiquetaTipoEpisodio, todayIso } from '@maternia/shared';
import { api, ApiError, mensajeDe } from '../api';
import { opcionesDe, useCatalogos } from '../catalogos';
import { useCarga } from '../hooks';
import { fecha } from '../format';
import { useAviso } from '../ui/Avisos';
import { Alerta, Boton, Campo, Casilla, Cargando, Dialogo, Encabezado, Etiqueta, Selector, Tarjeta, Vacio } from '../ui/componentes';

interface Caso { fechaReferencia: string; fechaClinicaEsperada: string }
const tonoEstado: Record<string, 'ok' | 'info' | 'neutro'> = { VIGENTE: 'ok', PROGRAMADA: 'info', CERRADA: 'neutro' };

export function Reglas() {
  const { catalogos } = useCatalogos();
  const avisar = useAviso();
  const lista = useCarga(() => api<any[]>('clinico', '/reglas'), []);
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<'EMBARAZO' | 'PLANIFICACION' | ''>(''), [metodo, setMetodo] = useState(''), [intervalo, setIntervalo] = useState(''), [aviso, setAviso] = useState(''), [antelacion, setAntelacion] = useState(''), [desde, setDesde] = useState(todayIso());
  const [casos, setCasos] = useState<Caso[]>([]), [resultados, setResultados] = useState<any[] | null>(null), [confirmo, setConfirmo] = useState(false);
  const [intentado, setIntentado] = useState(false), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : NaN);
  const errores = {
    tipo: tipo ? undefined : 'Elige el proceso', metodo: tipo === 'PLANIFICACION' && !metodo ? 'Elige el método' : undefined,
    intervalo: !(num(intervalo) >= 1 && num(intervalo) <= 365) ? 'Entre 1 y 365 días' : undefined,
    aviso: !(num(aviso) >= 0 && num(aviso) <= num(intervalo)) ? 'Debe ser un número que no supere el intervalo' : undefined,
    antelacion: !(num(antelacion) >= 0 && num(antelacion) <= 60) ? 'Entre 0 y 60 días' : undefined,
    desde: desde ? undefined : 'Indica desde cuándo rige'
  };
  const cuerpo = () => ({ tipo, metodo: tipo === 'PLANIFICACION' ? metodo : undefined, intervaloDias: num(intervalo), avisoDias: num(aviso), antelacionDias: num(antelacion), vigenteDesde: desde, casos: casos.filter(c => c.fechaReferencia && c.fechaClinicaEsperada) });
  const reiniciar = () => { setTipo(''); setMetodo(''); setIntervalo(''); setAviso(''); setAntelacion(''); setDesde(todayIso()); setCasos([]); setResultados(null); setConfirmo(false); setIntentado(false); setError(''); };
  async function probar() {
    setIntentado(true); setError('');
    if (Object.values(errores).some(Boolean)) return;
    try { setResultados((await api<any>('clinico', '/reglas/simular', { cuerpo: cuerpo() })).resultados); } catch (e) { setError(mensajeDe(e)); }
  }
  async function guardar() {
    setIntentado(true); setError('');
    if (Object.values(errores).some(Boolean)) return;
    setOcupado(true);
    try { const r = await api<any>('clinico', '/reglas', { cuerpo: { ...cuerpo(), confirmar: true } }); avisar(`Regla guardada como versión ${r.version}. La versión anterior quedó cerrada.`); setAbierto(false); reiniciar(); void lista.recargar(); }
    catch (e) { if (e instanceof ApiError && e.datos?.resultados) setResultados(e.datos.resultados); setError(mensajeDe(e)); } finally { setOcupado(false); }
  }
  const etiquetaRegla = (r: any) => etiquetaTipoEpisodio[r.tipo] + (r.metodoEtiqueta ? ' · ' + r.metodoEtiqueta : '');
  return <>
    <Encabezado titulo="Reglas de seguimiento" descripcion="Definen cada cuántos días corresponde el próximo control y cuándo avisar. Solo la obstetra las aprueba; cada cambio crea una versión nueva y los cálculos anteriores no se modifican."
      acciones={<Boton onClick={() => { reiniciar(); setAbierto(true); }}><Plus size={16} aria-hidden="true" />Nueva regla o versión</Boton>} />
    <Alerta tono="aviso" titulo="Las reglas de demostración no son criterio clínico">Las marcadas como «demostración» existen solo para probar el sistema. Reemplázalas con las reglas que tú apruebes.</Alerta>
    {lista.error && <Alerta tono="peligro">{lista.error}</Alerta>}
    <Tarjeta>{lista.cargando && !lista.datos ? <Cargando /> : !lista.datos?.length ? <Vacio titulo="No hay reglas" texto="Sin una regla vigente no se calculan fechas de control: el sistema lo avisa en lugar de inventarlas." /> :
      <div className="tabla-envoltura"><table><caption className="solo-lectores">Versiones de reglas</caption><thead><tr><th scope="col">Regla</th><th scope="col">Versión</th><th scope="col">Cada</th><th scope="col">Aviso</th><th scope="col">Recordatorio</th><th scope="col">Vigencia</th><th scope="col">Estado</th></tr></thead>
        <tbody>{lista.datos.map(r => <tr key={r.id}><td><strong>{etiquetaRegla(r)}</strong>{r.esDemostracion && <> <Etiqueta tono="aviso">Demostración</Etiqueta></>}<br /><small>Aprobó {r.creadaPor}</small></td><td>v{r.version}</td><td>{r.intervaloDias} días</td><td>{r.avisoDias} días antes</td><td>{r.antelacionDias} días antes</td>
          <td>{fecha(r.vigenteDesde)} → {r.vigenteHasta ? fecha(r.vigenteHasta) : 'sin fin'}</td><td><Etiqueta tono={tonoEstado[r.estado]}>{{ VIGENTE: 'Vigente', PROGRAMADA: 'Programada', CERRADA: 'Cerrada' }[r.estado as string]}</Etiqueta></td></tr>)}</tbody></table></div>}</Tarjeta>
    <Dialogo abierto={abierto} ancho="ancho" titulo="Nueva regla o versión" cerrar={() => setAbierto(false)} pie={<><Boton variante="secundario" onClick={() => setAbierto(false)}>Cancelar</Boton><Boton variante="secundario" onClick={() => void probar()}>Probar casos</Boton><Boton cargando={ocupado} disabled={!confirmo} onClick={() => void guardar()}>Aprobar y activar</Boton></>}>
      {error && <Alerta tono="peligro">{error}</Alerta>}
      <Alerta tono="info">Si ya existe una regla para el mismo proceso y método, esta será su versión siguiente y cerrará la anterior el día previo a su vigencia.</Alerta>
      <div className="rejilla">
        <Selector etiqueta="Proceso" value={tipo} onChange={e => { setTipo(e.target.value as any); setMetodo(''); }} opciones={Object.entries(etiquetaTipoEpisodio).map(([valor, texto]) => ({ valor, texto }))} error={intentado ? errores.tipo : undefined} />
        {tipo === 'PLANIFICACION' && <Selector etiqueta="Método" value={metodo} onChange={e => setMetodo(e.target.value)} opciones={opcionesDe(catalogos, 'METODO_PLANIFICACION')} error={intentado ? errores.metodo : undefined} />}
        <Campo etiqueta="Intervalo entre controles (días)" inputMode="numeric" value={intervalo} onChange={e => setIntervalo(e.target.value)} error={intentado ? errores.intervalo : undefined} />
        <Campo etiqueta="Avisar con (días de anticipación)" inputMode="numeric" value={aviso} onChange={e => setAviso(e.target.value)} error={intentado ? errores.aviso : undefined} ayuda="Ejemplo: 7 → desde 7 días antes del control, te aparece como «próximo» en Seguimiento. Es un aviso para ti." />
        <Campo etiqueta="Recordar a la paciente (días antes)" inputMode="numeric" value={antelacion} onChange={e => setAntelacion(e.target.value)} error={intentado ? errores.antelacion : undefined} ayuda="Ejemplo: 2 → la paciente recibe el mensaje de Telegram 2 días antes de su cita (si lo autorizó)." />
        <Campo etiqueta="Rige desde" type="date" value={desde} onChange={e => setDesde(e.target.value)} error={intentado ? errores.desde : undefined} />
      </div>
      <fieldset className="grupo"><legend>Casos de referencia (opcional)</legend>
        <p className="ayuda">Sirven para comprobar la regla: escribe una fecha de consulta y la fecha en que tú esperas el próximo control. Con «Probar casos» el sistema calcula y te dice si coinciden; si alguno no coincide, la regla no se activa.</p>
        {casos.map((c, i) => <div key={i} className="rejilla" style={{ marginTop: 10, alignItems: 'end' }}>
          <Campo etiqueta="Fecha de referencia" type="date" value={c.fechaReferencia} onChange={e => setCasos(casos.map((x, j) => (j === i ? { ...x, fechaReferencia: e.target.value } : x)))} />
          <Campo etiqueta="Control esperado" type="date" value={c.fechaClinicaEsperada} onChange={e => setCasos(casos.map((x, j) => (j === i ? { ...x, fechaClinicaEsperada: e.target.value } : x)))} />
          <div><Boton variante="enlace" onClick={() => setCasos(casos.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden="true" />Quitar</Boton></div></div>)}
        <div style={{ marginTop: 10 }}><Boton variante="secundario" className="btn-pequeno" onClick={() => setCasos([...casos, { fechaReferencia: '', fechaClinicaEsperada: '' }])}><Plus size={14} aria-hidden="true" />Agregar caso</Boton></div>
        {resultados && <p role="status" style={{ marginTop: 12, fontWeight: 650 }}>{resultados.filter(r => r.coincide).length} de {resultados.length} {resultados.length === 1 ? 'caso coincide' : 'casos coinciden'} con el cálculo.</p>}
        {resultados && <ul className="lista" style={{ marginTop: 6 }}>{resultados.map((r, i) => <li key={i}>{r.coincide ? <CheckCircle2 size={18} color="var(--ok)" aria-label="Coincide" /> : <XCircle size={18} color="var(--peligro)" aria-label="No coincide" />}
          <span>{fecha(r.fechaReferencia)} → esperado {fecha(r.esperada)}, calculado <strong>{fecha(r.calculada)}</strong></span></li>)}</ul>}
      </fieldset>
      <Casilla etiqueta="Revisé esta regla y la apruebo para el seguimiento de las pacientes" checked={confirmo} onChange={e => setConfirmo(e.target.checked)} />
    </Dialogo>
  </>;
}
