import { useMemo, useState } from 'react';
import { etiquetaServicio } from '@maternia/shared';
import { api, mensajeDe } from '../api';
import { useCarga } from '../hooks';
import { fechaHora } from '../format';
import { Alerta, Campo, Cargando, Encabezado, Etiqueta, Selector, Tarjeta, Vacio } from '../ui/componentes';

interface Fila { id: string; servicio: string; actor: string; accion: string; resumen: string; fecha: string }
const SERVICIOS = ['identidad', 'clinico', 'comunicaciones'] as const;

export function Bitacora() {
  const datos = useCarga(async () => {
    const r = await Promise.allSettled(SERVICIOS.map(s => api<Fila[]>(s, '/auditoria')));
    const filas = r.flatMap(x => (x.status === 'fulfilled' ? x.value : [])).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const fallos = r.map((x, i) => (x.status === 'rejected' ? `${etiquetaServicio[SERVICIOS[i]]}: ${mensajeDe(x.reason)}` : null)).filter(Boolean) as string[];
    return { filas, fallos };
  }, []);
  const [servicio, setServicio] = useState(''), [texto, setTexto] = useState('');
  const visibles = useMemo(() => (datos.datos?.filas ?? []).filter(f => (!servicio || f.servicio === servicio) && (!texto || (f.actor + ' ' + f.resumen).toLowerCase().includes(texto.toLowerCase()))), [datos.datos, servicio, texto]);
  return <>
    <Encabezado titulo="Bitácora de actividad" descripcion="Quién hizo qué y cuándo, en los tres servicios. No contiene datos clínicos, contraseñas ni códigos." />
    {datos.datos?.fallos.map(f => <Alerta key={f} tono="aviso" titulo="Una bitácora no está disponible">{f}</Alerta>)}
    <Tarjeta>
      <div className="buscador" style={{ marginBottom: 14 }}>
        <Selector etiqueta="Servicio" opcional value={servicio} marcador="Todos" onChange={e => setServicio(e.target.value)} opciones={SERVICIOS.map(s => ({ valor: s, texto: etiquetaServicio[s] }))} />
        <Campo etiqueta="Buscar" opcional type="search" value={texto} onChange={e => setTexto(e.target.value)} placeholder="Nombre o acción" />
      </div>
      {datos.cargando && !datos.datos ? <Cargando /> : !visibles.length ? <Vacio titulo="No hay actividad con ese filtro" /> :
        <div className="tabla-envoltura"><table><caption className="solo-lectores">Actividad reciente</caption><thead><tr><th scope="col">Fecha</th><th scope="col">Servicio</th><th scope="col">Quién</th><th scope="col">Qué hizo</th></tr></thead>
          <tbody>{visibles.slice(0, 300).map(f => <tr key={f.servicio + f.id}><td style={{ whiteSpace: 'nowrap' }}>{fechaHora(f.fecha)}</td><td><Etiqueta tono="rosa">{etiquetaServicio[f.servicio]}</Etiqueta></td><td>{f.actor}</td><td>{f.resumen}</td></tr>)}</tbody></table></div>}
    </Tarjeta>
  </>;
}
