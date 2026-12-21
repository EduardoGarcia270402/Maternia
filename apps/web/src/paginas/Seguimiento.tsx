import { useState } from 'react';
import { Link } from 'react-router-dom';
import { etiquetaEstadoEvento, etiquetaSemaforo, etiquetaTipoEpisodio } from '@maternia/shared';
import { api } from '../api';
import { etiquetaDe, useCatalogos } from '../catalogos';
import { useCarga } from '../hooks';
import { fecha, fechaHora } from '../format';
import { Alerta, Boton, Cargando, Encabezado, Etiqueta, Tarjeta, Vacio } from '../ui/componentes';
import { CitaDialogo, ModoCita } from './ficha/CitaAcciones';

const tono: Record<string, 'ok' | 'aviso' | 'peligro'> = { VERDE: 'ok', AMARILLO: 'aviso', ROJO: 'peligro' };
const filtros = [{ v: 'TODOS', t: 'Todos' }, { v: 'ROJO', t: 'Vencidos' }, { v: 'AMARILLO', t: 'Próximos' }, { v: 'SIN_CITA', t: 'Sin cita acordada' }];

export function Seguimiento() {
  const { catalogos } = useCatalogos();
  const lista = useCarga(() => api<any[]>('clinico', '/seguimiento'), []);
  const [filtro, setFiltro] = useState('TODOS'), [modo, setModo] = useState<ModoCita>(null);
  const visibles = (lista.datos ?? []).filter(x => filtro === 'TODOS' || (filtro === 'SIN_CITA' ? x.estado === 'VIGENTE' : x.semaforo === filtro));
  return <>
    <Encabezado titulo="Seguimiento" descripcion="Controles de embarazo y de planificación familiar calculados con las reglas aprobadas. El color indica tiempo, no gravedad clínica." />
    <Tarjeta>
      <div role="group" aria-label="Filtrar controles" className="acciones" style={{ marginBottom: 14 }}>
        {filtros.map(f => <Boton key={f.v} variante={filtro === f.v ? 'primario' : 'secundario'} className="btn-pequeno" aria-pressed={filtro === f.v} onClick={() => setFiltro(f.v)}>{f.t}</Boton>)}
      </div>
      {lista.error && <Alerta tono="peligro">{lista.error}</Alerta>}
      {lista.cargando && !lista.datos ? <Cargando /> : !visibles.length ? <Vacio titulo="No hay controles en esta vista" texto="Los controles aparecen al registrar consultas con una regla vigente." /> :
        <div className="tabla-envoltura"><table><caption className="solo-lectores">Controles pendientes</caption>
          <thead><tr><th scope="col">Estado</th><th scope="col">Paciente</th><th scope="col">Seguimiento</th><th scope="col">Control</th><th scope="col">Cita</th><th scope="col"><span className="solo-lectores">Acciones</span></th></tr></thead>
          <tbody>{visibles.map(x => <tr key={x.id}>
            <td>{x.cita && new Date(x.cita.fecha) >= new Date() ? <Etiqueta tono="info">Con cita</Etiqueta> : <Etiqueta tono={tono[x.semaforo]}>{etiquetaSemaforo[x.semaforo]}</Etiqueta>}</td>
            <td><Link to={`/pacientes/${x.paciente.id}/seguimiento`}><strong>{x.paciente.nombre}</strong></Link><br /><small>{x.paciente.numeroHistoria}</small></td>
            <td>{etiquetaTipoEpisodio[x.episodio.tipo]}{x.episodio.metodo ? <><br /><small>{etiquetaDe(catalogos, 'METODO_PLANIFICACION', x.episodio.metodo)}</small></> : null}</td>
            <td>{fecha(x.fechaClinica)}<br /><small>Aviso desde {fecha(x.fechaAviso)} · regla v{x.reglaVersion}</small>{x.semaforo === 'ROJO' && x.cita && <><br /><small>La fecha prevista ya pasó; la cita acordada lo cubre.</small></>}</td>
            <td>{x.cita ? <strong>{fechaHora(x.cita.fecha)}</strong> : <small>{etiquetaEstadoEvento[x.estado]}</small>}</td>
            <td>{x.estado === 'VIGENTE' ? <Boton className="btn-pequeno" onClick={() => setModo({ tipo: 'agendar', eventoId: x.id, sugerida: x.fechaClinica })}>Acordar cita</Boton> : <Link className="btn btn-secundario btn-pequeno" to={`/pacientes/${x.paciente.id}/atencion`}>Registrar consulta</Link>}</td></tr>)}</tbody></table></div>}
      <p className="ayuda" style={{ marginTop: 12 }}>«Con cita»: el control ya tiene fecha acordada; se cierra solo cuando registras la consulta de ese día. «Sin cita acordada»: acuerda una fecha con la paciente.</p>
    </Tarjeta>
    <CitaDialogo modo={modo} cerrar={() => setModo(null)} listo={() => void lista.recargar()} />
  </>;
}
