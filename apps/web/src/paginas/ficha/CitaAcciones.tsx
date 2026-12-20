import { useEffect, useState } from 'react';
import { api, mensajeDe } from '../../api';
import { enDiasLocal, fecha, hoyIso, localAIso } from '../../format';
import { useAviso } from '../../ui/Avisos';
import { Alerta, AreaTexto, Boton, Campo, Casilla, Dialogo } from '../../ui/componentes';

type Modo = { tipo: 'agendar'; eventoId: string; sugerida?: string } | { tipo: 'reprogramar'; citaId: string } | { tipo: 'anular'; citaId: string } | null;

/** Diálogo único para agendar, reprogramar y anular, con confirmación del efecto sobre el recordatorio. */
export function CitaDialogo({ modo, cerrar, listo }: { modo: Modo; cerrar: () => void; listo: () => void }) {
  const avisar = useAviso();
  const [cuando, setCuando] = useState(enDiasLocal(7)), [motivo, setMotivo] = useState(''), [acepto, setAcepto] = useState(false), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const sugerida = modo?.tipo === 'agendar' ? modo.sugerida : undefined;
  const vencida = !!sugerida && sugerida < hoyIso();
  useEffect(() => { if (modo?.tipo === 'agendar') setCuando(sugerida && !vencida ? sugerida + 'T09:00' : enDiasLocal(3)); else if (modo) setCuando(enDiasLocal(7)); setMotivo(''); setError(''); }, [modo]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!modo) return null;
  const necesitaFecha = modo.tipo !== 'anular', necesitaMotivo = modo.tipo !== 'agendar';
  const titulo = { agendar: 'Acordar fecha de la cita', reprogramar: 'Reprogramar cita', anular: 'Anular cita' }[modo.tipo];
  const valido = (!necesitaFecha || (!!cuando && acepto)) && (!necesitaMotivo || motivo.trim().length >= 5);
  async function enviar() {
    if (!modo) return;
    setOcupado(true); setError('');
    try {
      if (modo.tipo === 'agendar') await api('clinico', `/seguimiento/${modo.eventoId}/cita`, { cuerpo: { fechaHora: localAIso(cuando) } });
      if (modo.tipo === 'reprogramar') await api('clinico', `/citas/${modo.citaId}/reprogramar`, { cuerpo: { fechaHora: localAIso(cuando), motivo } });
      if (modo.tipo === 'anular') await api('clinico', `/citas/${modo.citaId}/anular`, { cuerpo: { motivo } });
      avisar(modo.tipo === 'anular' ? 'Cita anulada. Se canceló su recordatorio.' : 'Cita guardada. El recordatorio quedó programado si la paciente autorizó Telegram.'); setMotivo(''); setAcepto(false); cerrar(); listo();
    } catch (e) { setError(mensajeDe(e)); } finally { setOcupado(false); }
  }
  return <Dialogo abierto titulo={titulo} cerrar={cerrar} pie={<><Boton variante="secundario" onClick={cerrar}>Volver</Boton><Boton variante={modo.tipo === 'anular' ? 'peligro' : 'primario'} cargando={ocupado} disabled={!valido} onClick={() => void enviar()}>{modo.tipo === 'anular' ? 'Anular cita' : 'Guardar'}</Boton></>}>
    {error && <Alerta tono="peligro">{error}</Alerta>}
    {necesitaFecha && <Campo etiqueta="Fecha y hora acordadas" type="datetime-local" value={cuando} min={enDiasLocal(0, '00:00')} onChange={e => { setCuando(e.target.value); setAcepto(false); }} ayuda={sugerida ? (vencida ? `El control previsto era el ${fecha(sugerida)} y ya pasó: propón una fecha cercana. ` : `Propuesta: el día del control previsto (${fecha(sugerida)}) a las 09:00. `) + 'Cámbiala según lo que acordaron con la paciente.' : 'Hora de Ecuador. El sistema no ofrece turnos: registras lo acordado con la paciente.'} />}
    {necesitaFecha && <Casilla etiqueta="La paciente aceptó esta fecha y hora" checked={acepto} onChange={e => setAcepto(e.target.checked)} ayuda="Sin esta confirmación la cita no se guarda: la fecha propuesta es solo una sugerencia." />}
    {necesitaMotivo && <AreaTexto etiqueta="Motivo" rows={2} value={motivo} onChange={e => setMotivo(e.target.value)} error={motivo.length > 0 && motivo.trim().length < 5 ? 'Escribe al menos 5 caracteres' : undefined} />}
    {modo.tipo === 'anular' && <Alerta tono="aviso">El control volverá a quedar «sin cita acordada» y se cancelará el recordatorio programado.</Alerta>}
  </Dialogo>;
}
export type ModoCita = Modo;
