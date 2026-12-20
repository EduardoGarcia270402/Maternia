import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardPlus, Pencil, Send } from 'lucide-react';
import { api, mensajeDe } from '../../api';
import { etiquetaTipoEpisodio } from '@maternia/shared';
import { opcionesDe, useCatalogos } from '../../catalogos';
import { useCarga } from '../../hooks';
import { fecha } from '../../format';
import { useAviso } from '../../ui/Avisos';
import { Alerta, AreaTexto, Boton, Cargando, Dialogo, Etiqueta, Selector, Tarjeta, Vacio } from '../../ui/componentes';
import { useFicha } from './contexto';

export function Consultas() {
  const { paciente: p } = useFicha();
  const { catalogos } = useCatalogos();
  const avisar = useAviso();
  const lista = useCarga(() => api<any[]>('clinico', `/pacientes/${p.id}/consultas`), [p.id]);
  const [editar, setEditar] = useState<any>(null), [motivo, setMotivo] = useState(''), [notas, setNotas] = useState(''), [porque, setPorque] = useState(''), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const abrir = (c: any) => { setEditar(c); setMotivo(''); setNotas(c.notas); setPorque(''); setError(''); };
  async function guardar() {
    setOcupado(true); setError('');
    try { await api('clinico', '/consultas/' + editar.id, { metodo: 'PATCH', cuerpo: { motivoCorreccion: porque, motivo: motivo || undefined, notas: notas !== editar.notas ? notas : undefined } }); avisar('Corrección guardada. La versión anterior sigue consultable en el historial.'); setEditar(null); void lista.recargar(); }
    catch (e) { setError(mensajeDe(e)); } finally { setOcupado(false); }
  }
  async function autorizar(id: string) {
    try { await api('clinico', `/recomendaciones/${id}/autorizar`, { cuerpo: {} }); avisar('Recomendación autorizada. Se enviará por Telegram si la paciente tiene contacto verificado y consentimiento.'); void lista.recargar(); }
    catch (e) { avisar(mensajeDe(e), 'error'); }
  }
  return <>
    <Tarjeta titulo="Consultas de la paciente" acciones={<Link className="btn btn-primario btn-pequeno" to={`/pacientes/${p.id}/atencion`}><ClipboardPlus size={15} aria-hidden="true" />Registrar consulta</Link>}>
      {lista.error && <Alerta tono="peligro">{lista.error}</Alerta>}
      {lista.cargando && !lista.datos ? <Cargando /> : !lista.datos?.length ? <Vacio titulo="Aún no hay consultas" texto="Las consultas aparecen aquí en orden cronológico y no se sobrescriben." /> : (
        <ol className="linea-tiempo">{lista.datos.map(c => <li key={c.id}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}><strong>{fecha(c.fecha)}</strong><span>{c.motivo}</span><Etiqueta tono="rosa">{etiquetaTipoEpisodio[c.episodio.tipo]}</Etiqueta>
            {c.correcciones > 0 && <Link to="../historial"><Etiqueta tono="aviso">Corregida {c.correcciones} {c.correcciones === 1 ? 'vez' : 'veces'}</Etiqueta></Link>}</div>
          <p style={{ color: 'var(--tinta)', margin: '6px 0', whiteSpace: 'pre-wrap' }}>{c.notas}</p>
          {c.recomendaciones.map((r: any) => <div key={r.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0' }}>
            <Etiqueta tono={r.estado === 'AUTORIZADA' ? 'ok' : 'neutro'}>{r.estado === 'AUTORIZADA' ? 'Autorizada por la obstetra' : 'Nota interna'}</Etiqueta><span>{r.texto}</span>{r.estado === 'AUTORIZADA' && <small>Se envía por Telegram solo si la paciente tiene contacto verificado y consentimiento (míralo en Comunicación).</small>}
            {r.estado === 'INTERNA' && <Boton variante="enlace" onClick={() => void autorizar(r.id)}><Send size={14} aria-hidden="true" />Autorizar para Telegram</Boton>}</div>)}
          <small>Registrada por {c.autor}</small> <Boton variante="enlace" onClick={() => abrir(c)}><Pencil size={14} aria-hidden="true" />Corregir</Boton>
        </li>)}</ol>)}
    </Tarjeta>
    <Dialogo abierto={!!editar} titulo="Corregir consulta" cerrar={() => setEditar(null)} pie={<><Boton variante="secundario" onClick={() => setEditar(null)}>Cancelar</Boton><Boton cargando={ocupado} disabled={porque.trim().length < 5 || (!motivo && notas === editar?.notas)} onClick={() => void guardar()}>Guardar corrección</Boton></>}>
      {error && <Alerta tono="peligro">{error}</Alerta>}
      <Alerta tono="info">La consulta original no se borra: queda registrado el valor anterior, tu nombre, la fecha y el motivo.</Alerta>
      <Selector etiqueta="Motivo de la consulta" opcional value={motivo} marcador={`Sin cambio (${editar?.motivo ?? ''})`} onChange={e => setMotivo(e.target.value)} opciones={opcionesDe(catalogos, 'MOTIVO_CONSULTA')} />
      <AreaTexto etiqueta="Observaciones" rows={5} value={notas} onChange={e => setNotas(e.target.value)} />
      <AreaTexto etiqueta="¿Por qué se corrige?" rows={2} value={porque} onChange={e => setPorque(e.target.value)} error={porque.length > 0 && porque.trim().length < 5 ? 'Escribe al menos 5 caracteres' : undefined} />
    </Dialogo>
  </>;
}
