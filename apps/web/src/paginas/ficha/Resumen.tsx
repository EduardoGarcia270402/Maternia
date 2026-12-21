import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardPlus, CalendarX2, CalendarClock } from 'lucide-react';
import { ROLES, etiquetaMotivoIngreso, etiquetaTipoEpisodio } from '@maternia/shared';
import { etiquetaDe, useCatalogos } from '../../catalogos';
import { fecha, fechaHora } from '../../format';
import { Alerta, Boton, Tarjeta } from '../../ui/componentes';
import { AbrirEpisodio, CerrarEpisodio } from './EpisodioAcciones';
import { CitaDialogo, ModoCita } from './CitaAcciones';
import { useFicha } from './contexto';

export function Resumen() {
  const { paciente: p, recargar, rol } = useFicha();
  const { catalogos } = useCatalogos();
  const [abrir, setAbrir] = useState(false), [abrirEmbarazo, setAbrirEmbarazo] = useState(false), [cerrar, setCerrar] = useState(false), [cita, setCita] = useState<ModoCita>(null);
  const esO = rol === ROLES.OBSTETRA, e = p.episodioActivo, a = p.antecedentes;
  return <>
    <div className="dos">
      <Tarjeta titulo="Episodio activo" acciones={esO && (e ? <><Link className="btn btn-primario btn-pequeno" to={`/pacientes/${p.id}/atencion`}><ClipboardPlus size={15} aria-hidden="true" />Registrar consulta</Link><Boton variante="secundario" className="btn-pequeno" onClick={() => setCerrar(true)}>Cerrar episodio</Boton></> : <Boton className="btn-pequeno" onClick={() => setAbrir(true)}>Abrir episodio</Boton>)}>
        {!e ? <Alerta tono="aviso" titulo="No hay un episodio activo">{esO ? 'Abre un episodio de embarazo o de planificación familiar para poder registrar consultas.' : 'La obstetra abrirá el episodio que corresponda en la primera consulta.'}</Alerta> : (
          <dl className="datos">
            <div><dt>Tipo</dt><dd>{etiquetaTipoEpisodio[e.tipo]}</dd></div><div><dt>Inicio</dt><dd>{fecha(e.inicio)}</dd></div>
            {e.tipo === 'EMBARAZO' && <><div><dt>FUM</dt><dd>{fecha(e.fum)}</dd></div>{e.gestacion && <><div><dt>Edad gestacional</dt><dd>{e.gestacion.semanas} semanas, {e.gestacion.dias} días</dd></div><div><dt>Fecha probable de parto</dt><dd>{fecha(e.gestacion.fechaProbableParto)} <small>(orientativa)</small></dd></div></>}</>}
            {e.tipo === 'PLANIFICACION' && <div><dt>Método</dt><dd>{etiquetaDe(catalogos, 'METODO_PLANIFICACION', e.metodo)}</dd></div>}
          </dl>)}
        {esO && e && <p className="ayuda" style={{ marginTop: 12 }}>¿Cambió la situación de la paciente? Una paciente tiene un solo episodio activo: cierra este (parto, aborto, cambio de método…) para abrir otro. {e.tipo === 'PLANIFICACION' && <Boton variante="enlace" onClick={() => { setAbrirEmbarazo(true); setAbrir(true); }}>Registrar un embarazo</Boton>}</p>}
      </Tarjeta>
      {esO ? <Tarjeta titulo="Próxima cita" icono={<CalendarClock size={19} aria-hidden="true" />}>
        {p.proximaCita ? <><p style={{ fontSize: '1.15rem', fontWeight: 650, color: 'var(--tinta)' }}>{fechaHora(p.proximaCita.fecha)}</p>
          <div className="acciones" style={{ marginTop: 12 }}><Boton variante="secundario" className="btn-pequeno" onClick={() => setCita({ tipo: 'reprogramar', citaId: p.proximaCita.id })}>Reprogramar</Boton><Boton variante="secundario" className="btn-pequeno" onClick={() => setCita({ tipo: 'anular', citaId: p.proximaCita.id })}><CalendarX2 size={15} aria-hidden="true" />Anular</Boton></div></>
          : <p>No hay una cita acordada. Se agenda al registrar la consulta o desde <Link to="seguimiento">Seguimiento y citas</Link>.</p>}
        {p.ultimaConsulta && <p style={{ marginTop: 14 }}>Última consulta: <strong>{fecha(p.ultimaConsulta.fecha)}</strong> · {p.ultimaConsulta.motivo}</p>}
      </Tarjeta> : <Tarjeta titulo="Atención posterior"><p>Las consultas siguientes las registra la obstetra. Aquí puedes consultar y corregir la identificación y los antecedentes iniciales, y vincular el Telegram de la paciente.</p></Tarjeta>}
    </div>
    <div className="dos">
      <Tarjeta titulo="Identificación" acciones={<Link to="antecedentes">Ver y corregir</Link>}>
        <dl className="datos"><div><dt>Documento</dt><dd>{p.tipoDocumento === 'CEDULA' ? 'Cédula' : 'Pasaporte'} {p.documento}</dd></div><div><dt>Nacimiento</dt><dd>{fecha(p.fechaNacimiento)}</dd></div><div><dt>Teléfono</dt><dd>{p.telefono || '—'}</dd></div>
          <div><dt>Consentimiento de datos</dt><dd>{fecha(p.consentimiento.fecha)} <small>(registrado por {p.consentimiento.registradoPor})</small></dd></div></dl>
      </Tarjeta>
      {a && <Tarjeta titulo="Antecedentes" acciones={<Link to="antecedentes">Ver detalle</Link>}>
        <dl className="datos"><div><dt>Motivo de ingreso</dt><dd>{etiquetaMotivoIngreso[a.motivoIngreso]}</dd></div><div><dt>Fórmula obstétrica</dt><dd>G{a.gestas} P{a.partos} C{a.cesareas} A{a.abortos}</dd></div><div><dt>Grupo sanguíneo</dt><dd>{a.grupoSanguineo || 'No se conoce'}</dd></div><div><dt>Alergias</dt><dd>{a.alergias}</dd></div></dl>
      </Tarjeta>}
    </div>
    <AbrirEpisodio pacienteId={p.id} abierto={abrir} cerrar={() => { setAbrir(false); setAbrirEmbarazo(false); }} listo={recargar} tipoInicial={abrirEmbarazo ? 'EMBARAZO' : undefined} aviso={abrirEmbarazo ? 'Al guardar se cerrará la planificación familiar activa con el motivo «Embarazo» y se anulará su seguimiento pendiente.' : undefined} />
    {e && <CerrarEpisodio episodio={e} abierto={cerrar} cerrar={() => setCerrar(false)} listo={recargar} />}
    <CitaDialogo modo={cita} cerrar={() => setCita(null)} listo={recargar} />
  </>;
}
