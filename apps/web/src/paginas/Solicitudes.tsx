import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { etiquetaRol, etiquetaTipoSolicitud } from '@maternia/shared';
import { api, mensajeDe } from '../api';
import { useCarga } from '../hooks';
import { fechaHora } from '../format';
import { useAviso } from '../ui/Avisos';
import { Alerta, AreaTexto, Boton, Cargando, Confirmar, Dialogo, Encabezado, Etiqueta, Tarjeta, Vacio } from '../ui/componentes';

export function Solicitudes() {
  const avisar = useAviso();
  const [historial, setHistorial] = useState(false);
  const lista = useCarga(() => api<any[]>('identidad', '/solicitudes?estado=' + (historial ? 'TODAS' : 'PENDIENTE')), [historial]);
  const [rechazar, setRechazar] = useState<any>(null), [aprobar, setAprobar] = useState<any>(null), [motivo, setMotivo] = useState(''), [ocupado, setOcupado] = useState<string | null>(null), [error, setError] = useState('');
  async function resolver(s: any, aprobar: boolean, razon?: string) {
    setOcupado(s.id); setError('');
    try {
      const r = await api<any>('identidad', `/solicitudes/${s.id}/resolver`, { cuerpo: { aprobar, motivo: razon } });
      avisar(aprobar ? (r.correoEnviado === false ? 'Aprobada, pero no se pudo enviar el correo: pide al administrador que reenvíe el código.' : s.tipo === 'ALTA' ? 'Aprobada. Se envió el código de activación al correo del usuario.' : 'Solicitud aprobada.') : 'Solicitud rechazada.', r.correoEnviado === false ? 'info' : 'ok');
      setRechazar(null); setMotivo(''); void lista.recargar();
    } catch (e) { setError(mensajeDe(e)); } finally { setOcupado(null); }
  }
  return <>
    <Encabezado titulo="Solicitudes de cuenta" descripcion="El administrador técnico solicita las cuentas, los cambios de rol y las reactivaciones; nada que dé acceso clínico se activa sin tu aprobación."
      acciones={<Boton variante="secundario" aria-pressed={historial} onClick={() => setHistorial(!historial)}>{historial ? 'Ver solo pendientes' : 'Ver historial'}</Boton>} />
    {error && <Alerta tono="peligro">{error}</Alerta>}
    <Tarjeta>{lista.cargando && !lista.datos ? <Cargando /> : !lista.datos?.length ? <Vacio titulo={historial ? 'Aún no hay solicitudes' : 'No hay solicitudes pendientes'} /> :
      <ul className="lista">{lista.datos.map(s => <li key={s.id}>
        <div className="crece"><strong>{s.usuario.nombre}</strong><small>{s.usuario.correo} · {etiquetaTipoSolicitud[s.tipo]}{s.rolPropuesto ? ` como ${etiquetaRol[s.rolPropuesto]}` : ''}</small><small>Solicitó {s.solicitadaPor} · {fechaHora(s.solicitadaAt)}{s.estado !== 'PENDIENTE' && ` · ${s.estado === 'APROBADA' ? 'Aprobada' : 'Rechazada'} por ${s.resueltaPor}${s.motivo ? ` (${s.motivo})` : ''}`}</small></div>
        {s.estado === 'PENDIENTE' ? <div className="acciones"><Boton cargando={ocupado === s.id} className="btn-pequeno" onClick={() => setAprobar(s)}><Check size={15} aria-hidden="true" />Aprobar</Boton><Boton variante="secundario" className="btn-pequeno" onClick={() => { setRechazar(s); setMotivo(''); }}><X size={15} aria-hidden="true" />Rechazar</Boton></div> : <Etiqueta tono={s.estado === 'APROBADA' ? 'ok' : 'peligro'}>{s.estado === 'APROBADA' ? 'Aprobada' : 'Rechazada'}</Etiqueta>}</li>)}</ul>}</Tarjeta>
    <Confirmar abierto={!!aprobar} titulo="Aprobar solicitud" textoConfirmar="Aprobar" cargando={!!ocupado} cerrar={() => setAprobar(null)} alConfirmar={() => { const s = aprobar; setAprobar(null); void resolver(s, true); }}
      texto={aprobar && <p>{aprobar.usuario.nombre} · {etiquetaTipoSolicitud[aprobar.tipo]}{aprobar.rolPropuesto ? ` como ${etiquetaRol[aprobar.rolPropuesto]}` : ''}. {aprobar.tipo === 'ALTA' ? 'Se enviará un código de activación a su correo y podrá entrar al sistema.' : 'El cambio se aplicará de inmediato.'} Revisa que el correo y el rol sean los esperados.</p>} />
    <Dialogo abierto={!!rechazar} titulo="Rechazar solicitud" cerrar={() => setRechazar(null)} pie={<><Boton variante="secundario" onClick={() => setRechazar(null)}>Volver</Boton><Boton variante="peligro" cargando={!!ocupado} disabled={motivo.trim().length < 5} onClick={() => void resolver(rechazar, false, motivo)}>Rechazar</Boton></>}>
      <p>{rechazar?.usuario.nombre} · {rechazar && etiquetaTipoSolicitud[rechazar.tipo]}</p>
      <AreaTexto etiqueta="Motivo del rechazo" rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} error={motivo.length > 0 && motivo.trim().length < 5 ? 'Escribe al menos 5 caracteres' : undefined} />
    </Dialogo>
  </>;
}
