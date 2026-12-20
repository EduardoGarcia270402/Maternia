import { FormEvent, useEffect, useState } from 'react';
import { fumProblem, todayIso, etiquetaTipoEpisodio } from '@maternia/shared';
import { api, ApiError, mensajeDe } from '../../api';
import { opcionesDe, useCatalogos } from '../../catalogos';
import { useAviso } from '../../ui/Avisos';
import { Alerta, Boton, Campo, Confirmar, Dialogo, Selector } from '../../ui/componentes';

export function AbrirEpisodio({ pacienteId, abierto, cerrar, listo, tipoInicial, aviso }: { pacienteId: string; abierto: boolean; cerrar: () => void; listo: () => void; tipoInicial?: 'EMBARAZO' | 'PLANIFICACION'; aviso?: string }) {
  const { catalogos } = useCatalogos();
  const avisar = useAviso();
  const [tipo, setTipo] = useState<'EMBARAZO' | 'PLANIFICACION' | ''>(''), [fum, setFum] = useState(''), [metodo, setMetodo] = useState('');
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState(''), [pedirCierre, setPedirCierre] = useState(false), [intentado, setIntentado] = useState(false);
  useEffect(() => { if (abierto) { setTipo(tipoInicial ?? ''); setError(''); setIntentado(false); } }, [abierto, tipoInicial]);
  const errFum = tipo === 'EMBARAZO' ? (!fum ? 'Indica la fecha de última menstruación' : fumProblem(fum, todayIso()) ?? undefined) : undefined;
  const errMetodo = tipo === 'PLANIFICACION' && !metodo ? 'Elige el método' : undefined;
  async function guardar(cerrarPlanificacion = false) {
    setIntentado(true);
    if (!tipo || errFum || errMetodo) return;
    setOcupado(true); setError('');
    try {
      await api('clinico', `/pacientes/${pacienteId}/episodios`, { cuerpo: { tipo, fum: tipo === 'EMBARAZO' ? fum : undefined, metodo: tipo === 'PLANIFICACION' ? metodo : undefined, cerrarPlanificacion: cerrarPlanificacion || undefined } });
      avisar('Episodio abierto.'); setPedirCierre(false); cerrar(); listo();
    } catch (e) { if (e instanceof ApiError && e.datos?.requiereCierre) setPedirCierre(true); else setError(mensajeDe(e)); }
    finally { setOcupado(false); }
  }
  const enviar = (e: FormEvent) => { e.preventDefault(); void guardar(); };
  return <>
    <Dialogo abierto={abierto && !pedirCierre} titulo="Abrir episodio" cerrar={cerrar} pie={<><Boton variante="secundario" onClick={cerrar}>Cancelar</Boton><Boton cargando={ocupado} onClick={() => void guardar()}>Abrir episodio</Boton></>}>
      <form className="formulario" onSubmit={enviar} noValidate>
        {error && <Alerta tono="peligro">{error}</Alerta>}
        {aviso && <Alerta tono="aviso">{aviso}</Alerta>}
        <Selector etiqueta="Tipo de episodio" value={tipo} onChange={e => setTipo(e.target.value as any)} error={intentado && !tipo ? 'Elige el tipo' : undefined} opciones={Object.entries(etiquetaTipoEpisodio).map(([valor, texto]) => ({ valor, texto }))} />
        {tipo === 'EMBARAZO' && <Campo etiqueta="Fecha de última menstruación (FUM)" type="date" max={todayIso()} value={fum} onChange={e => setFum(e.target.value)} error={intentado ? errFum : undefined} />}
        {tipo === 'PLANIFICACION' && <Selector etiqueta="Método de planificación" value={metodo} onChange={e => setMetodo(e.target.value)} opciones={opcionesDe(catalogos, 'METODO_PLANIFICACION')} error={intentado ? errMetodo : undefined} />}
        <p className="ayuda">Una paciente tiene un solo episodio activo a la vez. Si ya hay uno, primero se cierra; solo la planificación familiar se cierra sola cuando empieza un embarazo.</p>
      </form>
    </Dialogo>
    <Confirmar abierto={pedirCierre} titulo="Cerrar la planificación actual" texto="La paciente tiene planificación familiar activa. Para registrar el embarazo se cerrará esa planificación con el motivo «Embarazo» y se anulará su seguimiento pendiente." textoConfirmar="Cerrar planificación y abrir embarazo" cargando={ocupado} alConfirmar={() => void guardar(true)} cerrar={() => setPedirCierre(false)} />
  </>;
}

export function CerrarEpisodio({ episodio, abierto, cerrar, listo }: { episodio: any; abierto: boolean; cerrar: () => void; listo: () => void }) {
  const { catalogos } = useCatalogos();
  const avisar = useAviso();
  const [motivo, setMotivo] = useState(''), [fecha, setFecha] = useState(todayIso()), [ocupado, setOcupado] = useState(false), [error, setError] = useState(''), [confirmando, setConfirmando] = useState(false);
  const tipoCat = episodio?.tipo === 'EMBARAZO' ? 'CIERRE_EMBARAZO' : 'CIERRE_PLANIFICACION';
  async function cerrarEpisodio() {
    setOcupado(true); setError('');
    try { await api('clinico', `/episodios/${episodio.id}/cerrar`, { cuerpo: { motivo, fecha } }); avisar('Episodio cerrado. El seguimiento pendiente y sus recordatorios quedaron anulados.'); setConfirmando(false); cerrar(); listo(); }
    catch (e) { setError(mensajeDe(e)); setConfirmando(false); } finally { setOcupado(false); }
  }
  return <>
    <Dialogo abierto={abierto && !confirmando} titulo="Cerrar episodio" cerrar={cerrar} pie={<><Boton variante="secundario" onClick={cerrar}>Cancelar</Boton><Boton disabled={!motivo || !fecha} onClick={() => setConfirmando(true)}>Continuar</Boton></>}>
      {error && <Alerta tono="peligro">{error}</Alerta>}
      <Selector etiqueta="Motivo de cierre" value={motivo} onChange={e => setMotivo(e.target.value)} opciones={opcionesDe(catalogos, tipoCat)} />
      <Campo etiqueta="Fecha de cierre" type="date" max={todayIso()} min={episodio?.inicio} value={fecha} onChange={e => setFecha(e.target.value)} />
    </Dialogo>
    <Confirmar abierto={confirmando} titulo="¿Cerrar este episodio?" peligro textoConfirmar="Cerrar episodio" cargando={ocupado} alConfirmar={() => void cerrarEpisodio()} cerrar={() => setConfirmando(false)}
      texto="Se anulará el seguimiento pendiente y se cancelarán los recordatorios de las citas ligadas. Esta acción no se puede deshacer; para seguir atendiendo se abre un episodio nuevo." />
  </>;
}
