import { FormEvent, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import { etiquetaTipoEpisodio, todayIso } from '@maternia/shared';
import { api, mensajeDe } from '../api';
import { etiquetaDe, opcionesDe, useCatalogos } from '../catalogos';
import { useCarga } from '../hooks';
import { enDiasLocal, fecha, fechaHora, localAIso } from '../format';
import { useAviso } from '../ui/Avisos';
import { Alerta, AreaTexto, Boton, Campo, Casilla, Cargando, Encabezado, Selector, Tarjeta } from '../ui/componentes';
import { AbrirEpisodio } from './ficha/EpisodioAcciones';

interface Recomendacion { texto: string; autorizar: boolean }

export function Atencion() {
  const { id } = useParams();
  const navegar = useNavigate();
  const avisar = useAviso();
  const { catalogos } = useCatalogos();
  const ficha = useCarga(() => api<any>('clinico', '/pacientes/' + id), [id]);
  const com = useCarga(() => api<any>('comunicaciones', `/pacientes/${id}/comunicacion`).catch(() => null), [id]);
  const [dia, setDia] = useState(todayIso()), [motivo, setMotivo] = useState(''), [notas, setNotas] = useState('');
  const [recs, setRecs] = useState<Recomendacion[]>([]), [proxima, setProximaValor] = useState(''), [acepto, setAcepto] = useState(false), [intentado, setIntentado] = useState(false);
  // Cualquier cambio de la fecha obliga a confirmar de nuevo que la paciente la aceptó.
  const setProxima = (v: string) => { setProximaValor(v); setAcepto(false); };
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState(''), [abrir, setAbrir] = useState(false);
  const episodio = ficha.datos?.episodioActivo;
  const sugerencia = useCarga(() => (episodio ? api<any>('clinico', `/pacientes/${id}/proximo-control?episodioId=${episodio.id}&fecha=${dia}`) : Promise.resolve(null)), [id, episodio?.id, dia]);
  const s = sugerencia.datos;
  const telegramRec = !!com.datos?.consentimientos?.find((c: any) => c.proposito === 'RECOMENDACION' && c.vigente);
  const telegramRecordatorio = !!com.datos?.consentimientos?.find((c: any) => c.proposito === 'RECORDATORIO' && c.vigente);
  const errores = useMemo(() => ({
    dia: dia > todayIso() ? 'La fecha no puede ser futura' : episodio && dia < episodio.inicio ? 'No puede ser anterior al inicio del episodio (' + fecha(episodio.inicio) + ')' : undefined,
    motivo: motivo ? undefined : 'Elige el motivo', notas: notas.trim().length < 3 ? 'Registra las observaciones de la consulta' : undefined,
    proxima: proxima && new Date(localAIso(proxima)) <= new Date() ? 'La cita debe ser en una fecha y hora futuras' : undefined,
    acepto: proxima && !acepto ? 'Confirma que la paciente aceptó esta fecha, o deja la fecha vacía' : undefined,
    recs: recs.some(r => r.texto.trim().length < 3) ? 'Escribe cada recomendación o quítala' : undefined
  }), [dia, motivo, notas, proxima, acepto, recs, episodio]);
  async function guardar(e: FormEvent) {
    e.preventDefault(); setIntentado(true); setError('');
    if (Object.values(errores).some(Boolean) || !episodio) return;
    setOcupado(true);
    try {
      const r = await api<any>('clinico', `/pacientes/${id}/atenciones`, { cuerpo: { episodioId: episodio.id, fecha: dia, motivo, notas, recomendaciones: recs.length ? recs : undefined, proximoControl: proxima ? { fechaHora: localAIso(proxima) } : undefined } });
      avisar('Consulta guardada.' + (r.citaId ? ' La cita quedó acordada.' : ''));
      r.advertencias?.forEach((a: string) => avisar(a, 'info'));
      if (recs.some(x => x.autorizar) && !telegramRec) avisar('La recomendación quedó registrada, pero no se enviará: la paciente no ha aceptado recibir recomendaciones por Telegram. Solo ella puede aceptarlo (con /ajustes en el bot); la pestaña Comunicación muestra su estado.', 'info');
      if (r.citaId && s?.regla && !telegramRecordatorio) avisar('La cita quedó acordada, pero la paciente no recibirá recordatorio por Telegram (sin contacto verificado o sin consentimiento).', 'info');
      navegar(`/pacientes/${id}/consultas`);
    } catch (err) { setError(mensajeDe(err)); } finally { setOcupado(false); }
  }
  if (ficha.cargando && !ficha.datos) return <Cargando />;
  if (ficha.error || !ficha.datos) return <Alerta tono="peligro">{ficha.error}</Alerta>;
  const p = ficha.datos;
  return <>
    <Encabezado migas={<nav className="migas"><Link to="/pacientes">Pacientes</Link> / <Link to={`/pacientes/${id}`}>{p.nombre}</Link> / Consulta</nav>} titulo="Registrar consulta" descripcion={`${p.nombre} · Historia ${p.numeroHistoria} · ${p.edad} años`} />
    {!episodio ? <Alerta tono="aviso" titulo="La paciente no tiene un episodio activo">Para registrar una consulta primero abre un episodio de embarazo o de planificación familiar. <Boton variante="enlace" onClick={() => setAbrir(true)}>Abrir episodio</Boton></Alerta> : (
      <form className="formulario" onSubmit={guardar} noValidate>
        {error && <Alerta tono="peligro">{error}</Alerta>}
        <Tarjeta titulo="1. Datos de la consulta">
          <div className="formulario">
            <p>Episodio: <strong>{etiquetaTipoEpisodio[episodio.tipo]}{episodio.metodo ? ' · ' + etiquetaDe(catalogos, 'METODO_PLANIFICACION', episodio.metodo) : ''}</strong>{episodio.gestacion && <> · {episodio.gestacion.semanas} semanas y {episodio.gestacion.dias} días</>}</p>
            <div className="rejilla">
              <Campo etiqueta="Fecha de la consulta" type="date" max={todayIso()} min={episodio.inicio} value={dia} onChange={e => { setDia(e.target.value); setProxima(''); }} error={intentado ? errores.dia : undefined} />
              <Selector etiqueta="Motivo" value={motivo} onChange={e => setMotivo(e.target.value)} opciones={opcionesDe(catalogos, 'MOTIVO_CONSULTA')} error={intentado ? errores.motivo : undefined} />
            </div>
            <AreaTexto etiqueta="Observaciones de la consulta" rows={6} value={notas} onChange={e => setNotas(e.target.value)} error={intentado ? errores.notas : undefined} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="2. Recomendaciones" acciones={<Boton variante="secundario" className="btn-pequeno" onClick={() => setRecs([...recs, { texto: '', autorizar: false }])}><Plus size={15} aria-hidden="true" />Agregar</Boton>}>
          {!recs.length ? <p className="ayuda">Sin recomendaciones. Agrega las indicaciones que quieras dejar registradas; solo las que autorices se envían por Telegram.</p> :
            <div className="formulario">{recs.map((r, i) => <div key={i} className="grupo" style={{ display: 'grid', gap: 10 }}>
              <AreaTexto etiqueta={`Recomendación ${i + 1}`} rows={2} value={r.texto} onChange={e => setRecs(recs.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))} />
              <Casilla etiqueta="Autorizo enviarla a la paciente por Telegram" checked={r.autorizar} onChange={e => setRecs(recs.map((x, j) => (j === i ? { ...x, autorizar: e.target.checked } : x)))}
                ayuda={!telegramRec ? 'No se enviará a esta paciente: no ha aceptado recibir recomendaciones por Telegram (o no tiene Telegram vinculado). Quedará registrada igual en su historia.' : 'Se enviará tal como la escribes: evita datos clínicos delicados.'} />
              <div><Boton variante="enlace" onClick={() => setRecs(recs.filter((_, j) => j !== i))}><Trash2 size={14} aria-hidden="true" />Quitar</Boton></div></div>)}
              {intentado && errores.recs && <p className="error-texto" role="alert">{errores.recs}</p>}</div>}
        </Tarjeta>
        <Tarjeta titulo="3. Próximo control" icono={<CalendarClock size={19} aria-hidden="true" />}>
          <div className="formulario">
            {sugerencia.cargando && !s ? <Cargando /> : s?.regla ? (
              <div className="sugerencia"><strong>Sugerido: {fecha(s.fechaClinica)}</strong><small>Calculado con la regla v{s.regla.version} (cada {s.regla.intervaloDias} días). Aviso desde el {fecha(s.fechaAviso)}.</small>
                <div><Boton variante="secundario" className="btn-pequeno" onClick={() => setProxima(s.fechaClinica + 'T09:00')}>Proponer esta fecha a la paciente</Boton></div></div>
            ) : <Alerta tono="aviso" titulo="Requiere configuración">{s?.mensaje ?? 'No hay una regla vigente.'} Puedes acordar la cita igualmente, pero no tendrá recordatorio. <Link to="/reglas">Ir a Reglas</Link></Alerta>}
            <Campo etiqueta="Fecha y hora acordadas con la paciente" opcional type="datetime-local" min={enDiasLocal(0, '00:00')} value={proxima} onChange={e => setProxima(e.target.value)} error={intentado ? errores.proxima : undefined}
              ayuda={proxima && !errores.proxima ? `Se registrará: ${fechaHora(localAIso(proxima))} (hora de Ecuador).` : 'Solo si ya la acordaron con la paciente. Si no, déjala vacía: el control quedará en Seguimiento como «sin cita acordada».'} />
            {proxima && <><Casilla etiqueta="La paciente aceptó esta fecha y hora" checked={acepto} onChange={e => setAcepto(e.target.checked)} ayuda="La cita solo se registra cuando la paciente la acordó contigo." />{intentado && errores.acepto && <p className="error-texto" role="alert">{errores.acepto}</p>}</>}
            {proxima && s?.regla && <p className="ayuda">{telegramRecordatorio ? `Se enviará un recordatorio ${s.regla.antelacionDias} día(s) antes por Telegram.` : 'La paciente no recibirá recordatorio por Telegram (sin contacto verificado o sin consentimiento).'}</p>}
          </div>
        </Tarjeta>
        <div className="pie-formulario"><Link className="btn btn-secundario" to={`/pacientes/${id}`}>Cancelar</Link><Boton type="submit" cargando={ocupado}>Guardar consulta</Boton></div>
      </form>)}
    <AbrirEpisodio pacienteId={p.id} abierto={abrir} cerrar={() => setAbrir(false)} listo={() => void ficha.recargar()} />
  </>;
}
