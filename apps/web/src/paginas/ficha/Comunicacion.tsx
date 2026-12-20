import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { MessageCircle, QrCode } from 'lucide-react';
import { Proposito, ROLES, etiquetaEstadoMensaje, etiquetaProposito } from '@maternia/shared';
import { api, mensajeDe } from '../../api';
import { useCarga } from '../../hooks';
import { fecha, fechaHora } from '../../format';
import { useAviso } from '../../ui/Avisos';
import { Alerta, Boton, Cargando, Confirmar, Etiqueta, Tarjeta, Vacio } from '../../ui/componentes';
import { useFicha } from './contexto';

interface Enlace { token: string; url: string; expiraAt: string }
const tonoMsg: Record<string, 'ok' | 'info' | 'peligro' | 'aviso' | 'neutro'> = { ENVIADO: 'ok', SIMULADO: 'neutro', FALLIDO: 'peligro', BLOQUEADO: 'aviso', PROGRAMADO: 'info', CANCELADO: 'neutro' };
const origenTexto: Record<string, string> = { PACIENTE_TELEGRAM: 'La paciente aceptó en su Telegram', PACIENTE_STOP: 'La paciente escribió /stop', PERSONAL: 'Registrado en persona' };

export function Comunicacion() {
  const { paciente: p, rol, recargar: recargarFicha } = useFicha();
  const avisar = useAviso();
  const estado = useCarga(() => api<any>('comunicaciones', `/pacientes/${p.id}/comunicacion`), [p.id]);
  const esO = rol === ROLES.OBSTETRA;
  const mensajes = useCarga(() => (esO ? api<any[]>('comunicaciones', `/pacientes/${p.id}/mensajes`) : Promise.resolve([] as any[])), [p.id, esO]);
  const [enlace, setEnlace] = useState<Enlace | null>(null), [qr, setQr] = useState('');
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState(''), [confirmar, setConfirmar] = useState<null | { tipo: 'revocar'; p: Proposito } | { tipo: 'desvincular' }>(null);
  const e = estado.datos, contacto = e?.contacto, esperando = contacto?.estado === 'PENDIENTE_ACEPTACION';
  useEffect(() => { if (enlace?.url) void QRCode.toDataURL(enlace.url, { margin: 1, width: 220 }).then(setQr); else setQr(''); }, [enlace]);
  // Mientras se espera a la paciente, la pantalla se actualiza sola.
  useEffect(() => {
    if (!enlace && !esperando) return;
    const t = setInterval(() => void estado.recargar(), 3000);
    return () => clearInterval(t);
  }, [enlace, esperando]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (contacto && enlace) setEnlace(null); }, [contacto, enlace]);
  const previo = useRef<string | undefined>(undefined);
  useEffect(() => { if (estado.datos && previo.current !== (contacto?.estado ?? 'NINGUNO')) { if (previo.current !== undefined) recargarFicha(); previo.current = contacto?.estado ?? 'NINGUNO'; } }, [estado.datos, contacto?.estado]); // eslint-disable-line react-hooks/exhaustive-deps

  async function accion<T>(fn: () => Promise<T>, ok?: string) {
    setOcupado(true); setError('');
    try { const r = await fn(); if (ok) avisar(ok); return r; } catch (err) { setError(mensajeDe(err)); } finally { setOcupado(false); }
  }
  const refrescar = () => { void estado.recargar(); void mensajes.recargar(); };
  const generar = () => accion(async () => { setEnlace(await api<Enlace>('comunicaciones', '/vinculaciones', { cuerpo: { pacienteId: p.id } })); });
  const revocar = (proposito: Proposito) => accion(async () => { await api('comunicaciones', `/pacientes/${p.id}/consentimientos/revocar`, { cuerpo: { proposito } }); setConfirmar(null); refrescar(); }, 'Consentimiento revocado. Se cancelaron los mensajes pendientes de ese propósito.');
  const cancelarQr = () => accion(async () => { if (enlace) await api('comunicaciones', `/vinculaciones/${enlace.token}/cancelar`, { cuerpo: {} }); setEnlace(null); });
  const desvincular = () => accion(async () => { await api('comunicaciones', `/pacientes/${p.id}/contacto/desvincular`, { cuerpo: {} }); setConfirmar(null); refrescar(); }, 'Telegram desvinculado.');
  if (estado.cargando && !e) return <Cargando />;
  return <>
    <Alerta tono="info" titulo="El Telegram es opcional">La paciente se atiende igual si no lo desea. Es ella quien acepta, desde su propio teléfono, y puede retirarlo cuando quiera. Los mensajes llevan solo fecha y propósito, sin datos clínicos, y las recomendaciones requieren además la autorización de la obstetra.</Alerta>
    {(error || estado.error) && <Alerta tono="peligro">{error || estado.error}</Alerta>}
    <div className="dos">
      <Tarjeta titulo="Telegram de la paciente" icono={<MessageCircle size={19} aria-hidden="true" />}>
        {!contacto && !enlace && <div className="vacio" style={{ padding: 0, justifyItems: 'start', textAlign: 'left' }}>
          <p>{e?.desvinculado ? 'La paciente no tiene un Telegram vinculado (se desvinculó o no aceptó).' : 'Aún no hay un Telegram vinculado.'}</p>
          <ol style={{ color: 'var(--suave)', paddingLeft: 18, listStyle: 'decimal', display: 'grid', gap: 4 }}>
            <li>Genera el código QR y muéstraselo a la paciente.</li>
            <li>Ella lo escanea con la cámara de su teléfono y toca «Iniciar» en Telegram.</li>
            <li>El bot le explica qué recibirá y ella elige con un botón. Aquí verás el resultado.</li></ol>
          <Boton cargando={ocupado} onClick={() => void generar()}><QrCode size={16} aria-hidden="true" />Generar código QR</Boton></div>}
        {enlace && <div className="qr">
          <img src={qr} alt="Código QR para abrir el bot de Telegram" /><p>Pídele a la paciente que escanee este código con la cámara de su teléfono. <a href={enlace.url} target="_blank" rel="noreferrer">Abrir enlace</a></p>
          <p role="status"><Etiqueta tono="info">Esperando a la paciente…</Etiqueta></p>
          <small>El código vence a las {fechaHora(enlace.expiraAt).split(', ')[1]} y solo sirve una vez.</small>
          <Boton variante="enlace" onClick={() => void cancelarQr()}>Cancelar</Boton></div>}
        {esperando && <Alerta tono="aviso" titulo="Falta la decisión de la paciente">Escaneó el código. Ahora debe elegir en su teléfono qué acepta recibir; esta pantalla se actualiza sola cuando lo haga.
          <div className="acciones" style={{ marginTop: 10 }}><Boton variante="secundario" className="btn-pequeno" onClick={() => void generar()}>Generar un QR nuevo</Boton><Boton variante="enlace" onClick={() => void desvincular()}>Cancelar vinculación</Boton></div></Alerta>}
        {contacto?.estado === 'VERIFICADO' && <div style={{ display: 'grid', gap: 14 }}>
          <Etiqueta tono="ok">Telegram vinculado · {fecha(contacto.verificadoAt)}</Etiqueta>
          {!e.consentimientos.some((c: any) => c.vigente) && <Alerta tono="aviso" titulo="No se enviará ningún mensaje">El Telegram está vinculado, pero la paciente no tiene ningún consentimiento vigente. Solo ella puede activarlo escribiendo /ajustes al bot.</Alerta>}
          <ul className="lista">{e.consentimientos.map((c: any) => <li key={c.proposito}>
            <div className="crece"><strong>{etiquetaProposito[c.proposito]}</strong><small>{c.vigente ? `${origenTexto[c.origen] ?? 'Aceptado'} · ${fecha(c.otorgadoAt)}` : 'No aceptado. Solo la paciente puede activarlo, con /ajustes en el chat del bot.'}</small></div>
            {c.vigente ? <Boton variante="secundario" className="btn-pequeno" aria-label={`Revocar ${etiquetaProposito[c.proposito]}`} onClick={() => setConfirmar({ tipo: 'revocar', p: c.proposito })}>Revocar</Boton> : <Etiqueta>Sin consentimiento</Etiqueta>}</li>)}</ul>
          <div className="acciones"><Boton variante="secundario" className="btn-pequeno" onClick={() => void generar()}><QrCode size={15} aria-hidden="true" />Vincular otro teléfono</Boton><Boton variante="enlace" onClick={() => setConfirmar({ tipo: 'desvincular' })}>Desvincular Telegram</Boton></div></div>}
        {e?.historial?.length > 0 && <p className="ayuda" style={{ marginTop: 12 }}>Consentimientos retirados: {e.historial.map((h: any) => `${etiquetaProposito[h.proposito]} (${fecha(h.revocadoAt)}${h.origen === 'PACIENTE_STOP' ? ', la paciente escribió /stop' : ''})`).join('; ')}.</p>}
      </Tarjeta>
      {esO && <Tarjeta titulo="Mensajes">
        {!mensajes.datos?.length ? <Vacio titulo="Sin mensajes" texto="Los recordatorios de cita y las recomendaciones autorizadas aparecen aquí con su estado." /> :
          <ul className="lista">{mensajes.datos.map(m => <li key={m.id}><div className="crece"><strong>{etiquetaProposito[m.proposito]}</strong><small>{m.enviadoAt ? 'Procesado el ' + fechaHora(m.enviadoAt) : 'Programado para ' + fechaHora(m.programadoPara)}{m.resultado ? ` · ${m.resultado}` : ''}</small></div>
            <Etiqueta tono={tonoMsg[m.estado]}>{etiquetaEstadoMensaje[m.estado]}</Etiqueta>
            {m.estado === 'BLOQUEADO' && <small>Se enviará cuando la paciente acepte</small>}
            {m.estado === 'FALLIDO' && <Boton variante="secundario" className="btn-pequeno" onClick={() => void accion(async () => { await api('comunicaciones', `/mensajes/${m.id}/reintentar`, { cuerpo: {} }); refrescar(); }, 'Se reintentará el envío.')}>Reintentar</Boton>}</li>)}</ul>}
      </Tarjeta>}
    </div>
    <Confirmar abierto={confirmar?.tipo === 'revocar'} titulo="Revocar consentimiento" peligro textoConfirmar="Revocar" cargando={ocupado} cerrar={() => setConfirmar(null)} alConfirmar={() => confirmar?.tipo === 'revocar' && void revocar(confirmar.p)}
      texto="Se cancelarán los mensajes pendientes de ese propósito y no se enviarán nuevos. Solo la paciente podrá volver a aceptarlo, desde su Telegram." />
    <Confirmar abierto={confirmar?.tipo === 'desvincular'} titulo="Desvincular Telegram" peligro textoConfirmar="Desvincular" cargando={ocupado} cerrar={() => setConfirmar(null)} alConfirmar={() => void desvincular()}
      texto="Se borrará el contacto, se revocarán todos los consentimientos y se cancelarán los mensajes pendientes. La paciente puede volver a vincularse con un código QR nuevo." />
  </>;
}
