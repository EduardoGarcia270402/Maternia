import { Link, Navigate } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CalendarX2, ClipboardPlus, MessageSquareWarning, Search, UserPlus, UsersRound } from 'lucide-react';
import { ROLES, etiquetaProposito, etiquetaSemaforo, etiquetaTipoEpisodio, etiquetaTipoSolicitud } from '@maternia/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useCarga } from '../hooks';
import { fecha, hora } from '../format';
import { Alerta, Boton, Cargando, Encabezado, Etiqueta, Tarjeta, Vacio } from '../ui/componentes';

interface CitaDia { id: string; fecha: string; estado: string; paciente: { id: string; nombre: string; numeroHistoria: string } }
interface InicioDatos { fecha: string; citasHoy: CitaDia[]; seguimiento: null | { vencidos: number; proximos: number; sinCita: number; destacados: { id: string; semaforo: string; fechaClinica: string; paciente: { id: string; nombre: string; numeroHistoria: string }; episodio: { tipo: string } }[] } }
const estadoCita: Record<string, 'neutro' | 'ok' | 'aviso' | 'peligro'> = { CONFIRMADA: 'info' as any, ATENDIDA: 'ok', NO_ASISTIO: 'peligro', ANULADA: 'neutro', REPROGRAMADA: 'neutro' };
const tonoSemaforo: Record<string, 'ok' | 'aviso' | 'peligro'> = { VERDE: 'ok', AMARILLO: 'aviso', ROJO: 'peligro' };

export function Inicio() {
  const { usuario } = useAuth();
  if (usuario?.rol === ROLES.ADMIN_TECNICO) return <Navigate to="/cuentas" replace />;
  return usuario?.rol === ROLES.OBSTETRA ? <InicioObstetra nombre={usuario.nombre} /> : <InicioEnfermeria />;
}

function CitasHoy({ citas, conAccion }: { citas: CitaDia[]; conAccion: boolean }) {
  if (!citas.length) return <Vacio titulo="No hay citas para hoy" texto="Cuando acuerdes una cita aparecerá aquí el día que corresponde." />;
  return <ul className="lista">{citas.map(c => <li key={c.id}>
    <strong style={{ width: 56, fontSize: '1.05rem' }}>{hora(c.fecha)}</strong>
    <div className="crece"><strong>{c.paciente.nombre}</strong><small>Historia {c.paciente.numeroHistoria}</small></div>
    <Etiqueta tono={estadoCita[c.estado] ?? 'neutro'}>{({ CONFIRMADA: 'Por atender', ATENDIDA: 'Atendida', NO_ASISTIO: 'No asistió', ANULADA: 'Anulada', REPROGRAMADA: 'Reprogramada' } as Record<string, string>)[c.estado]}</Etiqueta>
    {conAccion && c.estado === 'CONFIRMADA' ? <Link className="btn btn-primario btn-pequeno" to={`/pacientes/${c.paciente.id}/atencion`}><ClipboardPlus size={16} aria-hidden="true" />Registrar consulta</Link> : <Link className="btn btn-secundario btn-pequeno" to={`/pacientes/${c.paciente.id}`}>Abrir ficha</Link>}
  </li>)}</ul>;
}

function InicioObstetra({ nombre }: { nombre: string }) {
  const inicio = useCarga(() => api<InicioDatos>('clinico', '/inicio'), []);
  const solicitudes = useCarga(() => api<any[]>('identidad', '/solicitudes'), []);
  const envios = useCarga(async () => {
    const lista = await api<any[]>('comunicaciones', '/mensajes/atencion');
    return Promise.all(lista.slice(0, 5).map(async m => ({ ...m, paciente: await api<any>('clinico', '/pacientes/' + m.pacienteId).catch(() => null) })));
  }, []);
  const s = inicio.datos?.seguimiento;
  return <>
    <Encabezado titulo={`Buen día, ${nombre.split(' ')[0]}`} descripcion={`Esto es lo que requiere tu atención hoy, ${fecha(inicio.datos?.fecha)}.`}
      acciones={<><Link to="/pacientes" className="btn btn-secundario"><Search size={17} aria-hidden="true" />Buscar paciente</Link></>} />
    {inicio.error && <Alerta tono="peligro">{inicio.error}</Alerta>}
    {!!solicitudes.datos?.length && <Alerta tono="aviso" titulo={`${solicitudes.datos.length} solicitud(es) de cuenta esperan tu aprobación`}>
      {solicitudes.datos.slice(0, 3).map(x => <div key={x.id}>{etiquetaTipoSolicitud[x.tipo]}: {x.usuario.nombre}</div>)}<Link to="/solicitudes">Revisar solicitudes</Link></Alerta>}
    {s && <div className="tres">
      <Link to="/seguimiento" className="cifra" style={{ textDecoration: 'none', color: 'inherit' }}><span className="ic" style={{ background: 'var(--peligro-bg)', color: 'var(--peligro)' }}><AlertTriangle size={22} aria-hidden="true" /></span><div><strong>{s.vencidos}</strong><br /><span>Controles vencidos sin cita</span></div></Link>
      <Link to="/seguimiento" className="cifra" style={{ textDecoration: 'none', color: 'inherit' }}><span className="ic" style={{ background: 'var(--aviso-bg)', color: 'var(--aviso)' }}><CalendarClock size={22} aria-hidden="true" /></span><div><strong>{s.proximos}</strong><br /><span>Controles próximos sin cita</span></div></Link>
      <Link to="/seguimiento" className="cifra" style={{ textDecoration: 'none', color: 'inherit' }}><span className="ic" style={{ background: 'var(--info-bg)', color: 'var(--info)' }}><CalendarX2 size={22} aria-hidden="true" /></span><div><strong>{s.sinCita}</strong><br /><span>Sin cita acordada (acuerda fecha con la paciente)</span></div></Link>
    </div>}
    <div className="dos">
      <Tarjeta titulo="Citas de hoy">{inicio.cargando ? <Cargando /> : <CitasHoy citas={inicio.datos?.citasHoy ?? []} conAccion />}</Tarjeta>
      <div style={{ display: 'grid', gap: 22 }}>
        <Tarjeta titulo="Controles que requieren seguimiento" acciones={<Link to="/seguimiento">Ver todos</Link>}>
          {inicio.cargando ? <Cargando /> : inicio.error ? <Vacio titulo="No se pudo cargar el seguimiento" texto="Revisa tu conexión e intenta de nuevo." accion={<Boton variante="secundario" className="btn-pequeno" onClick={() => void inicio.recargar()}>Reintentar</Boton>} /> : !s?.destacados.length ? <Vacio titulo="Todo al día" texto="No hay controles próximos ni vencidos sin cita." /> : <ul className="lista">{s.destacados.map(d => <li key={d.id}>
            <Etiqueta tono={tonoSemaforo[d.semaforo]}>{etiquetaSemaforo[d.semaforo]}</Etiqueta>
            <div className="crece"><strong>{d.paciente.nombre}</strong><small>{etiquetaTipoEpisodio[d.episodio.tipo]} · {fecha(d.fechaClinica)}</small></div>
            <Link to={`/pacientes/${d.paciente.id}/seguimiento`}>Abrir</Link></li>)}</ul>}
        </Tarjeta>
        {!!envios.datos?.length && <Tarjeta titulo="Mensajes que no salieron" icono={<MessageSquareWarning size={20} aria-hidden="true" />}>
          <ul className="lista">{envios.datos.map(m => <li key={m.id}><div className="crece"><strong>{m.paciente ? m.paciente.nombre : 'Paciente'}</strong><small>{etiquetaProposito[m.proposito]} · {m.resultado}</small></div><Link to={`/pacientes/${m.pacienteId}/comunicacion`}>Revisar</Link></li>)}</ul>
          <p className="ayuda" style={{ marginTop: 10 }}>Si el mensaje no pudo enviarse, avisa a la paciente por el contacto alternativo acordado.</p></Tarjeta>}
      </div>
    </div>
  </>;
}

function InicioEnfermeria() {
  const inicio = useCarga(() => api<InicioDatos>('clinico', '/inicio'), []);
  return <>
    <Encabezado titulo="Inicio" descripcion={`Pacientes citadas hoy, ${fecha(inicio.datos?.fecha)}.`}
      acciones={<><Link to="/pacientes" className="btn btn-secundario"><UsersRound size={17} aria-hidden="true" />Buscar paciente</Link><Link to="/pacientes/nueva" className="btn btn-primario"><UserPlus size={17} aria-hidden="true" />Registrar paciente</Link></>} />
    {inicio.error && <Alerta tono="peligro">{inicio.error}</Alerta>}
    <Tarjeta titulo="Citas de hoy">{inicio.cargando ? <Cargando /> : <CitasHoy citas={inicio.datos?.citasHoy ?? []} conAccion={false} />}</Tarjeta>
    <Alerta tono="info" titulo="Antes de registrar">Busca primero a la paciente por documento: si ya tiene historia, ábrela en lugar de crear otra. El registro nuevo también hace esa búsqueda por ti.</Alerta>
  </>;
}
