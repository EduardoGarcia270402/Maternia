import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { ClipboardPlus, CalendarClock, MessageCircle, MessageCircleOff } from 'lucide-react';
import { ROLES } from '@maternia/shared';
import { api } from '../../api';
import { useAuth } from '../../auth';
import { useCatalogos, etiquetaDe } from '../../catalogos';
import { useCarga } from '../../hooks';
import { fechaHora } from '../../format';
import { Alerta, Avatar, Cargando, Etiqueta } from '../../ui/componentes';

export function FichaLayout() {
  const { id } = useParams();
  const { usuario } = useAuth();
  const { catalogos } = useCatalogos();
  const ficha = useCarga(() => api<any>('clinico', '/pacientes/' + id), [id]);
  const com = useCarga(() => api<any>('comunicaciones', `/pacientes/${id}/comunicacion`), [id]);
  if (!usuario) return null;
  if (ficha.cargando && !ficha.datos) return <Cargando texto="Abriendo la ficha…" />;
  if (ficha.error || !ficha.datos) return <Alerta tono="peligro" titulo="No se pudo abrir la ficha">{ficha.error || 'La paciente no existe.'} <Link to="/pacientes">Volver a pacientes</Link></Alerta>;
  const p = ficha.datos, esO = usuario.rol === ROLES.OBSTETRA, e = p.episodioActivo;
  const telegram = com.datos?.contacto?.estado === 'VERIFICADO', telegramPendiente = com.datos?.contacto?.estado === 'PENDIENTE_ACEPTACION';
  const tabs = [{ a: '', t: 'Resumen' }, { a: 'antecedentes', t: 'Antecedentes' }, ...(esO ? [{ a: 'consultas', t: 'Consultas' }, { a: 'seguimiento', t: 'Seguimiento y citas' }] : []), { a: 'comunicacion', t: 'Comunicación' }, { a: 'historial', t: 'Historial de cambios' }];
  return <>
    <div className="ficha-cabecera">
      <nav className="migas" aria-label="Ruta"><Link to="/pacientes">Pacientes</Link> / <span aria-current="page">{p.nombre}</span></nav>
      <div className="ficha-id">
        <Avatar nombre={p.nombre} foto={p.foto} tamano={64} />
        <div style={{ flex: 1, minWidth: 220 }}><h1>{p.nombre}</h1>
          <div className="chips" style={{ marginTop: 8 }}>
            <Etiqueta>Historia {p.numeroHistoria}</Etiqueta><Etiqueta>{p.edad} años</Etiqueta><Etiqueta>{p.tipoDocumento === 'CEDULA' ? 'Cédula' : 'Pasaporte'} {p.documento}</Etiqueta>
            {e ? <Etiqueta tono="rosa">{e.tipo === 'EMBARAZO' ? `Embarazo${e.gestacion ? ` · ${e.gestacion.semanas} sem ${e.gestacion.dias} d` : ''}` : `Planificación · ${etiquetaDe(catalogos, 'METODO_PLANIFICACION', e.metodo)}`}</Etiqueta> : <Etiqueta tono="neutro">Sin episodio activo</Etiqueta>}
            {esO && p.proximaCita && <Etiqueta tono="info" icono={<CalendarClock size={13} aria-hidden="true" />}>Próxima cita {fechaHora(p.proximaCita.fecha)}</Etiqueta>}
            {!com.cargando && (telegram ? <Etiqueta tono="ok" icono={<MessageCircle size={13} aria-hidden="true" />}>Telegram vinculado</Etiqueta> : telegramPendiente ? <Etiqueta tono="aviso" icono={<MessageCircle size={13} aria-hidden="true" />}>Telegram: falta que ella elija</Etiqueta> : <Etiqueta icono={<MessageCircleOff size={13} aria-hidden="true" />}>Sin Telegram</Etiqueta>)}
          </div></div>
        {esO && <Link className="btn btn-primario" to={`/pacientes/${id}/atencion`}><ClipboardPlus size={17} aria-hidden="true" />Registrar consulta</Link>}
      </div>
      <nav className="pestanas" aria-label="Secciones de la ficha">{tabs.map(t => <NavLink key={t.a} to={t.a} end>{t.t}</NavLink>)}</nav>
    </div>
    <Outlet context={{ paciente: p, recargar: () => { void ficha.recargar(); void com.recargar(); }, rol: usuario.rol }} />
  </>;
}
