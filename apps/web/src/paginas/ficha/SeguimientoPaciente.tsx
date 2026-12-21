import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { etiquetaEstadoCita, etiquetaEstadoEvento, etiquetaSemaforo, etiquetaTipoEpisodio } from '@maternia/shared';
import { api, mensajeDe } from '../../api';
import { useCarga } from '../../hooks';
import { fecha, fechaHora } from '../../format';
import { useAviso } from '../../ui/Avisos';
import { Alerta, Boton, Cargando, Confirmar, Etiqueta, Tarjeta, Vacio } from '../../ui/componentes';
import { CitaDialogo, ModoCita } from './CitaAcciones';
import { useFicha } from './contexto';

const tono: Record<string, 'ok' | 'aviso' | 'peligro'> = { VERDE: 'ok', AMARILLO: 'aviso', ROJO: 'peligro' };
const tonoCita: Record<string, 'info' | 'ok' | 'peligro' | 'neutro'> = { CONFIRMADA: 'info', ATENDIDA: 'ok', NO_ASISTIO: 'peligro', REPROGRAMADA: 'neutro', ANULADA: 'neutro' };

export function SeguimientoPaciente() {
  const { paciente: p, recargar } = useFicha();
  const avisar = useAviso();
  const datos = useCarga(() => api<any>('clinico', `/pacientes/${p.id}/seguimiento`), [p.id]);
  const [modo, setModo] = useState<ModoCita>(null), [noAsistio, setNoAsistio] = useState<string | null>(null), [ocupado, setOcupado] = useState(false);
  const refrescar = () => { void datos.recargar(); recargar(); };
  async function marcarNoAsistio() {
    setOcupado(true);
    try { await api('clinico', `/citas/${noAsistio}/no-asistio`, { cuerpo: {} }); avisar('Inasistencia registrada. El control volvió a «sin cita acordada».'); setNoAsistio(null); refrescar(); }
    catch (e) { avisar(mensajeDe(e), 'error'); setNoAsistio(null); } finally { setOcupado(false); }
  }
  if (datos.cargando && !datos.datos) return <Cargando />;
  const d = datos.datos;
  return <>
    {datos.error && <Alerta tono="peligro">{datos.error}</Alerta>}
    <Tarjeta titulo="Próximos controles" icono={<CalendarPlus size={19} aria-hidden="true" />}>
      <p className="ayuda" style={{ marginBottom: 12 }}>Las fechas las calcula la regla vigente aprobada por la obstetra. El color indica tiempo, no gravedad clínica.</p>
      {!d?.eventos.length ? <Vacio titulo="No hay controles calculados" texto="Se calculan al registrar una consulta, cuando existe una regla vigente para el episodio." /> :
        <ul className="lista">{d.eventos.map((e: any) => <li key={e.id}>
          {e.semaforo ? <Etiqueta tono={tono[e.semaforo]}>{etiquetaSemaforo[e.semaforo]}</Etiqueta> : <Etiqueta>{etiquetaEstadoEvento[e.estado]}</Etiqueta>}
          <div className="crece"><strong>Control del {fecha(e.fechaClinica)}</strong><small>{etiquetaTipoEpisodio[e.episodio.tipo]} · calculado desde {fecha(e.fechaReferencia)} · regla v{e.reglaVersion} · {etiquetaEstadoEvento[e.estado]}</small></div>
          {e.estado === 'VIGENTE' && <Boton className="btn-pequeno" onClick={() => setModo({ tipo: 'agendar', eventoId: e.id, sugerida: e.fechaClinica })}>Acordar cita</Boton>}</li>)}</ul>}
    </Tarjeta>
    <Tarjeta titulo="Citas">
      {!d?.citas.length ? <Vacio titulo="Sin citas registradas" /> :
        <ul className="lista">{d.citas.map((c: any) => <li key={c.id}>
          <div className="crece"><strong>{fechaHora(c.fecha)}</strong><small>Acordada por {c.autor}{c.motivoCambio ? ` · ${c.motivoCambio}` : ''}</small></div>
          <Etiqueta tono={tonoCita[c.estado]}>{etiquetaEstadoCita[c.estado]}</Etiqueta>
          {c.estado === 'CONFIRMADA' && <div className="acciones">
            <Boton variante="secundario" className="btn-pequeno" onClick={() => setModo({ tipo: 'reprogramar', citaId: c.id })}>Reprogramar</Boton>
            <Boton variante="secundario" className="btn-pequeno" onClick={() => setModo({ tipo: 'anular', citaId: c.id })}>Anular</Boton>
            {new Date(c.fecha) < new Date() && <Boton variante="secundario" className="btn-pequeno" onClick={() => setNoAsistio(c.id)}>No asistió</Boton>}</div>}</li>)}</ul>}
    </Tarjeta>
    <CitaDialogo modo={modo} cerrar={() => setModo(null)} listo={refrescar} />
    <Confirmar abierto={!!noAsistio} titulo="Registrar inasistencia" texto="La paciente no asistió a esta cita. El control volverá a quedar sin cita acordada para que acuerdes otra fecha." cargando={ocupado} alConfirmar={() => void marcarNoAsistio()} cerrar={() => setNoAsistio(null)} />
  </>;
}
