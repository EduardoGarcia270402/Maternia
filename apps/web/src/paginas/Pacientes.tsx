import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { etiquetaTipoEpisodio } from '@maternia/shared';
import { api } from '../api';
import { useCarga } from '../hooks';
import { Alerta, Avatar, Cargando, Encabezado, Etiqueta, Tarjeta, Vacio } from '../ui/componentes';

export function Pacientes() {
  const [q, setQ] = useState(''), [consulta, setConsulta] = useState('');
  useEffect(() => { const t = setTimeout(() => setConsulta(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const lista = useCarga(() => api<any[]>('clinico', '/pacientes?q=' + encodeURIComponent(consulta)), [consulta]);
  return <>
    <Encabezado titulo="Pacientes" descripcion="Busca por nombre, apellido, documento o número de historia. Si no la encuentras, regístrala."
      acciones={<Link to="/pacientes/nueva" className="btn btn-primario"><UserPlus size={17} aria-hidden="true" />Registrar paciente</Link>} />
    <Tarjeta>
      <form role="search" className="buscador" onSubmit={e => e.preventDefault()}>
        <div className="campo"><label htmlFor="buscar">Buscar paciente</label><input id="buscar" type="search" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Ej.: Mena, 1713175071 o HC-000001" /></div>
      </form>
      <div aria-live="polite" style={{ marginTop: 14 }}>
        {lista.error && <Alerta tono="peligro">{lista.error}</Alerta>}
        {lista.cargando && !lista.datos ? <Cargando /> : !lista.datos?.length ? (
          <Vacio titulo={consulta ? 'No encontramos pacientes con ese dato' : 'Aún no hay pacientes registradas'} texto={consulta ? 'Revisa la escritura o prueba con el documento. Si es una paciente nueva, regístrala.' : undefined}
            accion={<Link to="/pacientes/nueva" className="btn btn-primario">Registrar paciente</Link>} />
        ) : <>
          <p className="ayuda" style={{ margin: '4px 0 10px' }}>{lista.datos.length} resultado(s){lista.datos.length === 50 ? ' (se muestran las primeras 50; afina la búsqueda)' : ''}</p>
          <ul className="lista">{lista.datos.map(p => <li key={p.id}>
            <Avatar nombre={p.nombre} tamano={44} />
            <div className="crece"><strong>{p.nombre}</strong><small>Historia {p.numeroHistoria} · {p.tipoDocumento === 'CEDULA' ? 'Cédula' : 'Pasaporte'} {p.documento} · {p.edad} años</small></div>
            {p.episodioActivo && <Etiqueta tono="rosa">{etiquetaTipoEpisodio[p.episodioActivo]}</Etiqueta>}
            <Link className="btn btn-secundario btn-pequeno" to={`/pacientes/${p.id}`}>Abrir ficha</Link></li>)}</ul></>}
      </div>
    </Tarjeta>
  </>;
}
