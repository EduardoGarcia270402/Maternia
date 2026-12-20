import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { CONSENTIMIENTO_DATOS_TEXTO, GRUPOS_SANGUINEOS, ageOn, documentProblem, gestationWeeks, probableDeliveryDate, TipoDocumento, todayIso, etiquetaMotivoIngreso } from '@maternia/shared';
import { api, ApiError, mensajeDe } from '../api';
import { useCatalogos } from '../catalogos';
import { fecha } from '../format';
import { DatosAntecedentes, Identificacion, hayErrores, validarAntecedentes, validarIdentificacion } from '../validaciones';
import { Alerta, AreaTexto, Boton, Campo, Casilla, Encabezado, GrupoCasillas, Pasos, Selector, Tarjeta } from '../ui/componentes';

const PASOS = ['Buscar', 'Consentimiento', 'Identificación', 'Antecedentes', 'Revisar'];
const vacioIdent: Identificacion = { tipoDocumento: 'CEDULA', documento: '', nombres: '', apellidos: '', fechaNacimiento: '', telefono: '' };
const vacioAnt: DatosAntecedentes = { motivoIngreso: '', gestas: '0', partos: '0', cesareas: '0', abortos: '0', fum: '', grupoSanguineo: '', personales: [], familiares: [], alergias: '', observaciones: '' };
const numero = (v: string) => v.replace(/\D/g, '').slice(0, 2);

export function PacienteNueva() {
  const { catalogos } = useCatalogos();
  const [paso, setPaso] = useState(0);
  const [ident, setIdent] = useState<Identificacion>(vacioIdent), [ant, setAnt] = useState<DatosAntecedentes>(vacioAnt);
  const [acepta, setAcepta] = useState(false), [intentado, setIntentado] = useState(false);
  const [busqueda, setBusqueda] = useState<null | { exacto: any; similares: any[] }>(null);
  const [similares, setSimilares] = useState<any[]>([]), [esOtra, setEsOtra] = useState(false), [motivoDup, setMotivoDup] = useState('');
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const [listo, setListo] = useState<null | { id: string; numeroHistoria: string }>(null);
  const eI = validarIdentificacion(ident), eA = validarAntecedentes(ant);
  const cambiarI = (k: keyof Identificacion, v: string) => setIdent(x => ({ ...x, [k]: v }));
  const cambiarA = <K extends keyof DatosAntecedentes>(k: K, v: DatosAntecedentes[K]) => setAnt(x => ({ ...x, [k]: v }));
  const irAlError = () => setTimeout(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
  const ir = (n: number) => { setPaso(n); setIntentado(false); setError(''); window.scrollTo({ top: 0 }); };

  async function buscar() {
    setIntentado(true); setError('');
    const p = documentProblem(ident.tipoDocumento, ident.documento); if (p) return;
    setOcupado(true);
    try { setBusqueda(await api('clinico', '/pacientes/verificar-duplicado', { cuerpo: { tipoDocumento: ident.tipoDocumento, documento: ident.documento } })); }
    catch (e) { setError(mensajeDe(e)); } finally { setOcupado(false); }
  }
  async function revisarIdentificacion() {
    setIntentado(true);
    if (hayErrores(eI)) { irAlError(); return; }
    setOcupado(true); setError('');
    try {
      const r = await api<{ exacto: any; similares: any[] }>('clinico', '/pacientes/verificar-duplicado', { cuerpo: { tipoDocumento: ident.tipoDocumento, documento: ident.documento, nombres: ident.nombres, apellidos: ident.apellidos, fechaNacimiento: ident.fechaNacimiento } });
      if (r.exacto) { setBusqueda(r); ir(0); return; }
      setSimilares(r.similares); setEsOtra(false); setMotivoDup('');
      if (!r.similares.length) ir(3);
    } catch (e) { setError(mensajeDe(e)); } finally { setOcupado(false); }
  }
  async function guardar() {
    setOcupado(true); setError('');
    try {
      const body = {
        consentimientoDatos: acepta, ...ident, telefono: ident.telefono || undefined,
        antecedentes: { motivoIngreso: ant.motivoIngreso, gestas: +ant.gestas, partos: +ant.partos, cesareas: +ant.cesareas, abortos: +ant.abortos, fum: ant.motivoIngreso === 'EMBARAZO' ? ant.fum : undefined, grupoSanguineo: ant.grupoSanguineo || undefined, personales: ant.personales, familiares: ant.familiares, alergias: ant.alergias, observaciones: ant.observaciones || undefined },
        confirmarDuplicado: similares.length ? motivoDup : undefined
      };
      setListo(await api('clinico', '/pacientes', { cuerpo: body }));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.datos?.pacienteId) { setBusqueda({ exacto: { id: e.datos.pacienteId, numeroHistoria: e.datos.numeroHistoria }, similares: [] }); ir(0); }
      else if (e instanceof ApiError && e.datos?.requiereConfirmacion) { setSimilares(e.datos.similares); ir(2); setError(e.message); }
      else setError(mensajeDe(e));
    } finally { setOcupado(false); }
  }

  if (listo) return <>
    <Encabezado titulo="Historia creada" />
    <Tarjeta><div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
      <Alerta tono="ok" titulo={`Número de historia ${listo.numeroHistoria}`}>La paciente quedó registrada con su consentimiento de datos. El número se generó automáticamente.</Alerta>
      <div className="acciones"><Link className="btn btn-primario" to={`/pacientes/${listo.id}`}>Abrir ficha</Link>
        <Link className="btn btn-secundario" to={`/pacientes/${listo.id}/comunicacion`}>Vincular Telegram (opcional)</Link>
        <Boton variante="secundario" onClick={() => { setListo(null); setIdent(vacioIdent); setAnt(vacioAnt); setAcepta(false); setBusqueda(null); setSimilares([]); ir(0); }}>Registrar otra paciente</Boton></div>
    </div></Tarjeta></>;

  const semanas = ant.motivoIngreso === 'EMBARAZO' && ant.fum && !eA.fum ? gestationWeeks(ant.fum, todayIso()) : null;
  return <>
    <Encabezado titulo="Registrar paciente" descripcion="Cinco pasos. Primero se busca para no duplicar historias, y el número de historia se genera solo." />
    <Pasos pasos={PASOS} actual={paso} />
    {error && <Alerta tono="peligro">{error}</Alerta>}

    {paso === 0 && <Tarjeta titulo="1. ¿Ya existe su historia?">
      <form className="formulario" onSubmit={e => { e.preventDefault(); void buscar(); }} noValidate>
        <div className="rejilla">
          <Selector etiqueta="Tipo de documento" marcador="" value={ident.tipoDocumento} onChange={e => { cambiarI('tipoDocumento', e.target.value); setBusqueda(null); }} opciones={[{ valor: 'CEDULA', texto: 'Cédula' }, { valor: 'PASAPORTE', texto: 'Pasaporte' }]} />
          <Campo etiqueta="Número de documento" inputMode={ident.tipoDocumento === 'CEDULA' ? 'numeric' : 'text'} value={ident.documento} maxLength={13} autoFocus onChange={e => { cambiarI('documento', e.target.value.trim()); setBusqueda(null); }} error={intentado ? documentProblem(ident.tipoDocumento as TipoDocumento, ident.documento) ?? undefined : undefined} />
        </div>
        <div className="pie-formulario"><Boton type="submit" cargando={ocupado}><Search size={16} aria-hidden="true" />Buscar</Boton></div>
      </form>
      {busqueda?.exacto && <Alerta tono="aviso" titulo={`Ya existe una historia con ese documento (${busqueda.exacto.numeroHistoria})`}><div className="acciones" style={{ marginTop: 8 }}><Link className="btn btn-primario btn-pequeno" to={`/pacientes/${busqueda.exacto.id}`}>Abrir ficha existente</Link></div></Alerta>}
      {busqueda && !busqueda.exacto && <div style={{ display: 'grid', gap: 12, marginTop: 14 }}><Alerta tono="ok">No hay una historia con ese documento. Puedes continuar con el registro.</Alerta><div className="pie-formulario"><Boton onClick={() => ir(1)}>Continuar <ArrowRight size={16} aria-hidden="true" /></Boton></div></div>}
    </Tarjeta>}

    {paso === 1 && <Tarjeta titulo="2. Consentimiento para el tratamiento de datos">
      <div className="formulario">
        <p className="texto-legal">{CONSENTIMIENTO_DATOS_TEXTO}</p>
        <Casilla etiqueta="La paciente leyó o escuchó este texto y acepta que se registren sus datos." checked={acepta} onChange={e => setAcepta(e.target.checked)} ayuda="Sin esta aceptación no se puede registrar a la paciente. El consentimiento para recibir mensajes por Telegram se pide aparte y es opcional." />
        <div className="pie-formulario"><Boton variante="secundario" onClick={() => ir(0)}><ArrowLeft size={16} aria-hidden="true" />Atrás</Boton><Boton disabled={!acepta} onClick={() => ir(2)}>Continuar <ArrowRight size={16} aria-hidden="true" /></Boton></div>
      </div></Tarjeta>}

    {paso === 2 && <Tarjeta titulo="3. Datos de identificación">
      <form className="formulario" onSubmit={e => { e.preventDefault(); void revisarIdentificacion(); }} noValidate>
        <div className="rejilla">
          <Campo etiqueta="Nombres" value={ident.nombres} onChange={e => cambiarI('nombres', e.target.value)} error={intentado ? eI.nombres : undefined} autoComplete="off" />
          <Campo etiqueta="Apellidos" value={ident.apellidos} onChange={e => cambiarI('apellidos', e.target.value)} error={intentado ? eI.apellidos : undefined} autoComplete="off" />
          <Campo etiqueta="Fecha de nacimiento" type="date" max={todayIso()} value={ident.fechaNacimiento} onChange={e => cambiarI('fechaNacimiento', e.target.value)} error={intentado ? eI.fechaNacimiento : undefined} ayuda={ident.fechaNacimiento && !eI.fechaNacimiento ? `Edad: ${ageOn(ident.fechaNacimiento, todayIso())} años` : undefined} />
          <Campo etiqueta="Teléfono" opcional inputMode="tel" value={ident.telefono} onChange={e => cambiarI('telefono', e.target.value)} error={intentado ? eI.telefono : undefined} />
        </div>
        <p className="ayuda">Documento: {ident.tipoDocumento === 'CEDULA' ? 'Cédula' : 'Pasaporte'} {ident.documento}</p>
        {!!similares.length && <Alerta tono="aviso" titulo="Hay pacientes con datos muy parecidos">
          <ul className="lista" style={{ margin: '8px 0' }}>{similares.map(s => <li key={s.id}><div className="crece"><strong>{s.nombre}</strong><small>{s.numeroHistoria} · nacimiento {fecha(s.fechaNacimiento)}</small></div><Link to={`/pacientes/${s.id}`}>Abrir</Link></li>)}</ul>
          <Casilla etiqueta="Es otra persona (no es ninguna de las anteriores)" checked={esOtra} onChange={e => setEsOtra(e.target.checked)} />
          {esOtra && <AreaTexto etiqueta="¿Por qué es otra persona?" value={motivoDup} onChange={e => setMotivoDup(e.target.value)} rows={2} error={motivoDup.trim().length > 0 && motivoDup.trim().length < 10 ? 'Escribe al menos 10 caracteres' : undefined} />}</Alerta>}
        <div className="pie-formulario"><Boton variante="secundario" onClick={() => ir(1)}><ArrowLeft size={16} aria-hidden="true" />Atrás</Boton>
          {similares.length ? <Boton disabled={!esOtra || motivoDup.trim().length < 10} onClick={() => ir(3)}>Continuar <ArrowRight size={16} aria-hidden="true" /></Boton> : <Boton type="submit" cargando={ocupado}>Continuar <ArrowRight size={16} aria-hidden="true" /></Boton>}</div>
      </form></Tarjeta>}

    {paso === 3 && <Tarjeta titulo="4. Antecedentes iniciales">
      <form className="formulario" onSubmit={e => { e.preventDefault(); setIntentado(true); if (!hayErrores(eA)) ir(4); else irAlError(); }} noValidate>
        <Selector etiqueta="Motivo de ingreso" value={ant.motivoIngreso} onChange={e => cambiarA('motivoIngreso', e.target.value as any)} error={intentado ? eA.motivoIngreso : undefined}
          opciones={[{ valor: 'EMBARAZO', texto: 'Control de embarazo' }, { valor: 'PLANIFICACION', texto: 'Planificación familiar' }]} ayuda="Con embarazo se abre su episodio automáticamente; la planificación la configura la obstetra al elegir el método." />
        <fieldset className="grupo"><legend>Fórmula obstétrica</legend>
          <div className="rejilla-4">
            {(['gestas', 'partos', 'cesareas', 'abortos'] as const).map(k => <Campo key={k} etiqueta={{ gestas: 'Gestas', partos: 'Partos', cesareas: 'Cesáreas', abortos: 'Abortos' }[k]} inputMode="numeric" value={ant[k]} onChange={e => cambiarA(k, numero(e.target.value))} error={k === 'gestas' && intentado ? eA.gestas : undefined} />)}
          </div>
          <p className="ayuda" style={{ marginTop: 8 }}>Gestas incluye el embarazo actual. Partos, cesáreas y abortos no pueden superar las gestas anteriores.</p></fieldset>
        {ant.motivoIngreso === 'EMBARAZO' && <Campo etiqueta="Fecha de última menstruación (FUM)" type="date" max={todayIso()} value={ant.fum} onChange={e => cambiarA('fum', e.target.value)} error={intentado ? eA.fum : undefined}
          ayuda={semanas ? `${semanas.semanas} semanas y ${semanas.dias} días · fecha probable de parto ${fecha(probableDeliveryDate(ant.fum))} (orientativa)` : undefined} />}
        <Selector etiqueta="Grupo sanguíneo" opcional value={ant.grupoSanguineo} onChange={e => cambiarA('grupoSanguineo', e.target.value)} marcador="No se conoce" opciones={GRUPOS_SANGUINEOS.map(g => ({ valor: g, texto: g }))} />
        <GrupoCasillas leyenda="Antecedentes personales" opciones={catalogos.ANTECEDENTE_PERSONAL ?? []} seleccion={ant.personales} cambiar={s => cambiarA('personales', s)} ayuda="Marca los que apliquen. Si no hay ninguno, déjalos sin marcar." />
        <GrupoCasillas leyenda="Antecedentes familiares" opciones={catalogos.ANTECEDENTE_FAMILIAR ?? []} seleccion={ant.familiares} cambiar={s => cambiarA('familiares', s)} />
        <div style={{ display: 'grid', gap: 8 }}><Campo etiqueta="Alergias" value={ant.alergias} onChange={e => cambiarA('alergias', e.target.value)} error={intentado ? eA.alergias : undefined} />
          <div><Boton variante="secundario" className="btn-pequeno" onClick={() => cambiarA('alergias', 'Ninguna conocida')}>Ninguna conocida</Boton></div></div>
        <AreaTexto etiqueta="Observaciones" opcional rows={3} value={ant.observaciones} onChange={e => cambiarA('observaciones', e.target.value)} ayuda="Solo lo que no esté cubierto por las opciones anteriores." />
        <div className="pie-formulario"><Boton variante="secundario" onClick={() => ir(2)}><ArrowLeft size={16} aria-hidden="true" />Atrás</Boton><Boton type="submit">Revisar <ArrowRight size={16} aria-hidden="true" /></Boton></div>
      </form></Tarjeta>}

    {paso === 4 && <Tarjeta titulo="5. Revisar y guardar">
      <div className="formulario">
        <dl className="datos">
          <div><dt>Paciente</dt><dd>{ident.nombres} {ident.apellidos}</dd></div>
          <div><dt>Documento</dt><dd>{ident.tipoDocumento === 'CEDULA' ? 'Cédula' : 'Pasaporte'} {ident.documento}</dd></div>
          <div><dt>Nacimiento</dt><dd>{fecha(ident.fechaNacimiento)} ({ageOn(ident.fechaNacimiento, todayIso())} años)</dd></div>
          <div><dt>Motivo de ingreso</dt><dd>{ant.motivoIngreso && etiquetaMotivoIngreso[ant.motivoIngreso]}</dd></div>
          <div><dt>Fórmula obstétrica</dt><dd>G{ant.gestas} P{ant.partos} C{ant.cesareas} A{ant.abortos}</dd></div>
          {ant.motivoIngreso === 'EMBARAZO' && <div><dt>FUM</dt><dd>{fecha(ant.fum)}</dd></div>}
          <div><dt>Grupo sanguíneo</dt><dd>{ant.grupoSanguineo || 'No se conoce'}</dd></div>
          <div><dt>Alergias</dt><dd>{ant.alergias}</dd></div>
          <div><dt>Consentimiento de datos</dt><dd>Aceptado</dd></div>
        </dl>
        <Alerta tono="info">Al guardar se genera el número de historia. Los datos se pueden corregir después, dejando registrado el motivo.</Alerta>
        <div className="pie-formulario"><Boton variante="secundario" onClick={() => ir(3)}><ArrowLeft size={16} aria-hidden="true" />Atrás</Boton><Boton cargando={ocupado} onClick={() => void guardar()}><CheckCircle2 size={17} aria-hidden="true" />Guardar historia</Boton></div>
      </div></Tarjeta>}
  </>;
}
