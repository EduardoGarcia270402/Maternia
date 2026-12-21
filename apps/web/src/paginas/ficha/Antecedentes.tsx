import { useMemo, useState } from 'react';
import { Pencil } from 'lucide-react';
import { GRUPOS_SANGUINEOS, etiquetaMotivoIngreso } from '@maternia/shared';
import { api, mensajeDe } from '../../api';
import { etiquetaDe, useCatalogos } from '../../catalogos';
import { fecha } from '../../format';
import { DatosAntecedentes, Identificacion, hayErrores, validarAntecedentes, validarIdentificacion } from '../../validaciones';
import { useAviso } from '../../ui/Avisos';
import { Alerta, AreaTexto, Boton, Campo, Dialogo, GrupoCasillas, Selector, Tarjeta } from '../../ui/componentes';
import { useFicha } from './contexto';

const lista = (c: any, tipo: string, codigos: string[]) => (codigos.length ? codigos.map(x => etiquetaDe(c, tipo, x)).join(', ') : 'Ninguno');

export function Antecedentes() {
  const { paciente: p, recargar } = useFicha();
  const { catalogos } = useCatalogos();
  const [editar, setEditar] = useState(false);
  const a = p.antecedentes;
  return <>
    <div className="dos">
      <Tarjeta titulo="Identificación" acciones={<Boton variante="secundario" className="btn-pequeno" onClick={() => setEditar(true)}><Pencil size={15} aria-hidden="true" />Corregir datos</Boton>}>
        <dl className="datos">
          <div><dt>Nombres</dt><dd>{p.nombres}</dd></div><div><dt>Apellidos</dt><dd>{p.apellidos}</dd></div>
          <div><dt>Documento</dt><dd>{p.tipoDocumento === 'CEDULA' ? 'Cédula' : 'Pasaporte'} {p.documento}</dd></div><div><dt>Nacimiento</dt><dd>{fecha(p.fechaNacimiento)} · {p.edad} años</dd></div><div><dt>Teléfono</dt><dd>{p.telefono || '—'}</dd></div>
        </dl>
      </Tarjeta>
      <Tarjeta titulo="Antecedentes iniciales">
        <dl className="datos">
          <div><dt>Motivo de ingreso</dt><dd>{etiquetaMotivoIngreso[a.motivoIngreso]}</dd></div>
          <div><dt>Fórmula obstétrica</dt><dd>Gestas {a.gestas} · Partos {a.partos} · Cesáreas {a.cesareas} · Abortos {a.abortos}</dd></div>
          {a.fum && <div><dt>FUM al ingreso</dt><dd>{fecha(a.fum)}</dd></div>}
          <div><dt>Grupo sanguíneo</dt><dd>{a.grupoSanguineo || 'No se conoce'}</dd></div>
          <div className="ancho"><dt>Personales</dt><dd>{lista(catalogos, 'ANTECEDENTE_PERSONAL', a.personales)}</dd></div>
          <div className="ancho"><dt>Familiares</dt><dd>{lista(catalogos, 'ANTECEDENTE_FAMILIAR', a.familiares)}</dd></div>
          <div><dt>Alergias</dt><dd>{a.alergias}</dd></div>
          {a.observaciones && <div><dt>Observaciones</dt><dd>{a.observaciones}</dd></div>}
        </dl>
        <p className="ayuda" style={{ marginTop: 14 }}>Registrado por {p.consentimiento.registradoPor}. Toda corrección conserva el valor anterior, la autora y el motivo.</p>
      </Tarjeta>
    </div>
    {editar && <Corregir paciente={p} cerrar={() => setEditar(false)} listo={recargar} />}
  </>;
}

function Corregir({ paciente: p, cerrar, listo }: { paciente: any; cerrar: () => void; listo: () => void }) {
  const { catalogos } = useCatalogos();
  const avisar = useAviso();
  const a0 = p.antecedentes;
  const inicial = useMemo(() => ({
    ident: { tipoDocumento: p.tipoDocumento, documento: p.documento, nombres: p.nombres, apellidos: p.apellidos, fechaNacimiento: p.fechaNacimiento, telefono: p.telefono ?? '' } as Identificacion,
    ant: { motivoIngreso: a0.motivoIngreso, gestas: String(a0.gestas), partos: String(a0.partos), cesareas: String(a0.cesareas), abortos: String(a0.abortos), fum: a0.fum ?? '', grupoSanguineo: a0.grupoSanguineo ?? '', personales: a0.personales, familiares: a0.familiares, alergias: a0.alergias, observaciones: a0.observaciones ?? '' } as DatosAntecedentes
  }), [p, a0]);
  const [ident, setIdent] = useState(inicial.ident), [ant, setAnt] = useState(inicial.ant), [motivo, setMotivo] = useState('');
  const [intentado, setIntentado] = useState(false), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const eI = validarIdentificacion(ident), eA = validarAntecedentes(ant);
  const cambios = useMemo(() => {
    const c: Record<string, unknown> = {}, ca: Record<string, unknown> = {};
    for (const k of ['tipoDocumento', 'documento', 'nombres', 'apellidos', 'fechaNacimiento'] as const) if (ident[k] !== inicial.ident[k]) c[k] = ident[k];
    if (ident.telefono !== inicial.ident.telefono && ident.telefono) c.telefono = ident.telefono;
    for (const k of ['gestas', 'partos', 'cesareas', 'abortos'] as const) if (ant[k] !== inicial.ant[k]) ca[k] = +ant[k];
    if (ant.fum !== inicial.ant.fum && ant.fum) ca.fum = ant.fum;
    if (ant.grupoSanguineo !== inicial.ant.grupoSanguineo && ant.grupoSanguineo) ca.grupoSanguineo = ant.grupoSanguineo;
    for (const k of ['alergias', 'observaciones'] as const) if (ant[k] !== inicial.ant[k] && (ant[k] || k === 'observaciones')) ca[k] = ant[k];
    for (const k of ['personales', 'familiares'] as const) if (JSON.stringify([...ant[k]].sort()) !== JSON.stringify([...inicial.ant[k]].sort())) ca[k] = ant[k];
    if (Object.keys(ca).length) c.antecedentes = ca;
    return c;
  }, [ident, ant, inicial]);
  const hay = Object.keys(cambios).length > 0;
  async function guardar() {
    setIntentado(true);
    if (hayErrores(eI) || hayErrores(eA) || motivo.trim().length < 5 || !hay) return;
    setOcupado(true); setError('');
    try { await api('clinico', `/pacientes/${p.id}`, { metodo: 'PATCH', cuerpo: { motivo, cambios } }); avisar('Corrección guardada. Quedó registrado el valor anterior.'); cerrar(); listo(); }
    catch (e) { setError(mensajeDe(e)); } finally { setOcupado(false); }
  }
  const setI = (k: keyof Identificacion, v: string) => setIdent(x => ({ ...x, [k]: v }));
  const setA = <K extends keyof DatosAntecedentes>(k: K, v: DatosAntecedentes[K]) => setAnt(x => ({ ...x, [k]: v }));
  return <Dialogo abierto ancho="ancho" titulo="Corregir datos de la paciente" cerrar={cerrar} pie={<><Boton variante="secundario" onClick={cerrar}>Cancelar</Boton><Boton cargando={ocupado} disabled={!hay} onClick={() => void guardar()}>Guardar corrección</Boton></>}>
    {error && <Alerta tono="peligro">{error}</Alerta>}
    <Alerta tono="info">Cambia solo lo que está mal. Cada campo modificado se guarda con su valor anterior, tu nombre, la fecha y el motivo.</Alerta>
    <div className="rejilla">
      <Campo etiqueta="Nombres" value={ident.nombres} onChange={e => setI('nombres', e.target.value)} error={intentado ? eI.nombres : undefined} />
      <Campo etiqueta="Apellidos" value={ident.apellidos} onChange={e => setI('apellidos', e.target.value)} error={intentado ? eI.apellidos : undefined} />
      <Selector etiqueta="Tipo de documento" marcador="" value={ident.tipoDocumento} onChange={e => setI('tipoDocumento', e.target.value)} opciones={[{ valor: 'CEDULA', texto: 'Cédula' }, { valor: 'PASAPORTE', texto: 'Pasaporte' }]} />
      <Campo etiqueta="Documento" value={ident.documento} onChange={e => setI('documento', e.target.value.trim())} error={intentado ? eI.documento : undefined} />
      <Campo etiqueta="Fecha de nacimiento" type="date" value={ident.fechaNacimiento} onChange={e => setI('fechaNacimiento', e.target.value)} error={intentado ? eI.fechaNacimiento : undefined} />
      <Campo etiqueta="Teléfono" opcional value={ident.telefono} onChange={e => setI('telefono', e.target.value)} error={intentado ? eI.telefono : undefined} />
    </div>
    <fieldset className="grupo"><legend>Fórmula obstétrica</legend><div className="rejilla-4">
      {(['gestas', 'partos', 'cesareas', 'abortos'] as const).map(k => <Campo key={k} etiqueta={{ gestas: 'Gestas', partos: 'Partos', cesareas: 'Cesáreas', abortos: 'Abortos' }[k]} inputMode="numeric" value={ant[k]} onChange={e => setA(k, e.target.value.replace(/\D/g, '').slice(0, 2))} error={k === 'gestas' && intentado ? eA.gestas : undefined} />)}</div></fieldset>
    <div className="rejilla">
      {ant.motivoIngreso === 'EMBARAZO' && <Campo etiqueta="FUM" type="date" value={ant.fum} onChange={e => setA('fum', e.target.value)} error={intentado ? eA.fum : undefined} />}
      <Selector etiqueta="Grupo sanguíneo" opcional value={ant.grupoSanguineo} onChange={e => setA('grupoSanguineo', e.target.value)} marcador="No se conoce" opciones={GRUPOS_SANGUINEOS.map(g => ({ valor: g, texto: g }))} />
      <Campo etiqueta="Alergias" value={ant.alergias} onChange={e => setA('alergias', e.target.value)} error={intentado ? eA.alergias : undefined} />
    </div>
    <GrupoCasillas leyenda="Antecedentes personales" opciones={catalogos.ANTECEDENTE_PERSONAL ?? []} seleccion={ant.personales} cambiar={s => setA('personales', s)} />
    <GrupoCasillas leyenda="Antecedentes familiares" opciones={catalogos.ANTECEDENTE_FAMILIAR ?? []} seleccion={ant.familiares} cambiar={s => setA('familiares', s)} />
    <AreaTexto etiqueta="Observaciones" opcional rows={2} value={ant.observaciones} onChange={e => setA('observaciones', e.target.value)} />
    <AreaTexto etiqueta="Motivo de la corrección" rows={2} value={motivo} onChange={e => setMotivo(e.target.value)} error={intentado && motivo.trim().length < 5 ? 'Explica el motivo (mínimo 5 caracteres)' : undefined} />
  </Dialogo>;
}
