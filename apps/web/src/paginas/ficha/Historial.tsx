import { api } from '../../api';
import { useCarga } from '../../hooks';
import { camposEtiqueta, fechaHora, valorLegible } from '../../format';
import { Alerta, Cargando, Tarjeta, Vacio } from '../../ui/componentes';
import { useFicha } from './contexto';

export function Historial() {
  const { paciente: p } = useFicha();
  const h = useCarga(() => api<any[]>('clinico', `/pacientes/${p.id}/historial`), [p.id]);
  return <Tarjeta titulo="Historial de cambios">
    <p className="ayuda" style={{ marginBottom: 12 }}>Aquí quedan los valores anteriores de cada corrección, con quién la hizo, cuándo y por qué. Nada se sobrescribe sin dejar rastro.</p>
    {h.error && <Alerta tono="peligro">{h.error}</Alerta>}
    {h.cargando && !h.datos ? <Cargando /> : !h.datos?.length ? <Vacio titulo="No hay correcciones" texto="Los datos de esta historia se conservan tal como se registraron." /> :
      <div className="tabla-envoltura"><table><caption className="solo-lectores">Correcciones de la historia {p.numeroHistoria}</caption><thead><tr><th scope="col">Fecha</th><th scope="col">Dato</th><th scope="col">Antes</th><th scope="col">Después</th><th scope="col">Motivo</th><th scope="col">Quién</th></tr></thead>
        <tbody>{h.datos.map(x => <tr key={x.id}><td>{fechaHora(x.fecha)}</td><td>{camposEtiqueta[x.campo] ?? x.campo}</td><td>{valorLegible(x.anterior)}</td><td>{valorLegible(x.nuevo)}</td><td>{x.motivo}</td><td>{x.autor}</td></tr>)}</tbody></table></div>}
  </Tarjeta>;
}
