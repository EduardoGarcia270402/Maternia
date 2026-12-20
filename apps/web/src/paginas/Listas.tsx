import { FormEvent, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, mensajeDe } from '../api';
import { useCatalogos } from '../catalogos';
import { useAviso } from '../ui/Avisos';
import { Alerta, Boton, Campo, Encabezado, Etiqueta, Tarjeta } from '../ui/componentes';

const LISTAS = [
  { tipo: 'ANTECEDENTE_PERSONAL', titulo: 'Antecedentes personales' }, { tipo: 'ANTECEDENTE_FAMILIAR', titulo: 'Antecedentes familiares' },
  { tipo: 'METODO_PLANIFICACION', titulo: 'Métodos de planificación familiar' }, { tipo: 'MOTIVO_CONSULTA', titulo: 'Motivos de consulta' }
];
const SOLO_LECTURA = [{ tipo: 'CIERRE_EMBARAZO', titulo: 'Motivos de cierre de embarazo' }, { tipo: 'CIERRE_PLANIFICACION', titulo: 'Motivos de cierre de planificación' }];

export function Listas() {
  const { catalogos, recargar } = useCatalogos();
  const avisar = useAviso();
  const [nuevo, setNuevo] = useState<Record<string, string>>({}), [error, setError] = useState('');
  async function agregar(e: FormEvent, tipo: string) {
    e.preventDefault(); setError('');
    try { await api('clinico', '/catalogos', { cuerpo: { tipo, etiqueta: nuevo[tipo] } }); setNuevo({ ...nuevo, [tipo]: '' }); avisar('Opción agregada.'); recargar(); }
    catch (err) { setError(mensajeDe(err)); }
  }
  return <>
    <Encabezado titulo="Listas de opciones" descripcion="Lo que las enfermeras y tú eligen en los formularios. Agrega lo que falte; así se evita escribir texto libre." />
    <Alerta tono="info">La lista inicial es una propuesta de trabajo: revísala y ajústala a la práctica del consultorio.</Alerta>
    {error && <Alerta tono="peligro">{error}</Alerta>}
    <div className="dos">{LISTAS.map(l => <Tarjeta key={l.tipo} titulo={l.titulo}>
      <div className="chips" style={{ marginBottom: 14 }}>{(catalogos[l.tipo] ?? []).map(x => <Etiqueta key={x.codigo} tono="rosa">{x.etiqueta}</Etiqueta>)}</div>
      <form className="buscador" onSubmit={e => void agregar(e, l.tipo)}><Campo etiqueta="Nueva opción" value={nuevo[l.tipo] ?? ''} onChange={e => setNuevo({ ...nuevo, [l.tipo]: e.target.value })} /><Boton type="submit" variante="secundario" disabled={(nuevo[l.tipo] ?? '').trim().length < 3} style={{ alignSelf: 'flex-end' }}><Plus size={16} aria-hidden="true" />Agregar</Boton></form>
    </Tarjeta>)}</div>
    <div className="dos">{SOLO_LECTURA.map(l => <Tarjeta key={l.tipo} titulo={l.titulo}><div className="chips">{(catalogos[l.tipo] ?? []).map(x => <Etiqueta key={x.codigo}>{x.etiqueta}</Etiqueta>)}</div></Tarjeta>)}</div>
  </>;
}
