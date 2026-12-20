import { FormEvent, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { emailInDomain, etiquetaEstadoCuenta, etiquetaRol, etiquetaTipoSolicitud, validEcuadorId, validEmail } from '@maternia/shared';
import { api, mensajeDe } from '../api';
import { useAuth } from '../auth';
import { useCarga } from '../hooks';
import { useAviso } from '../ui/Avisos';
import { Alerta, Boton, Campo, Cargando, Confirmar, Dialogo, Encabezado, Etiqueta, Selector, Tarjeta, Vacio } from '../ui/componentes';

type Accion = { tipo: 'rol' | 'editar' | 'suspender' | 'reactivar'; cuenta: any } | null;
const tonoEstado: Record<string, 'ok' | 'aviso' | 'peligro' | 'info' | 'neutro'> = { ACTIVA: 'ok', PENDIENTE_APROBACION: 'aviso', PENDIENTE_ACTIVACION: 'info', SUSPENDIDA: 'peligro', RECHAZADA: 'neutro' };
const ROLES_ASIGNABLES = [{ valor: 'OBSTETRA', texto: 'Obstetra' }, { valor: 'ENFERMERIA', texto: 'Enfermería' }];

export function Cuentas() {
  const { usuario } = useAuth();
  const avisar = useAviso();
  const lista = useCarga(() => api<any[]>('identidad', '/cuentas'), []);
  const [nueva, setNueva] = useState(false), [accion, setAccion] = useState<Accion>(null), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  const [f, setF] = useState({ correo: '', cedula: '', nombres: '', apellidos: '', rol: '' }), [intentado, setIntentado] = useState(false), [rol, setRol] = useState(''), [nombres, setNombres] = useState(''), [apellidos, setApellidos] = useState('');
  const dominio = 'maternia.test';
  const [sugerencias, setSugerencias] = useState<string[]>([]);
  useEffect(() => {
    if (!nueva || f.nombres.trim().length < 2 || f.apellidos.trim().length < 2) { setSugerencias([]); return; }
    const t = setTimeout(() => { api<{ opciones: string[] }>('identidad', `/cuentas/sugerir-correos?nombres=${encodeURIComponent(f.nombres)}&apellidos=${encodeURIComponent(f.apellidos)}`).then(r => setSugerencias(r.opciones)).catch(() => setSugerencias([])); }, 350);
    return () => clearTimeout(t);
  }, [nueva, f.nombres, f.apellidos]);
  const eF = {
    correo: !validEmail(f.correo) ? 'Escribe un correo válido' : !emailInDomain(f.correo, dominio) ? `Solo se admiten correos @${dominio}` : undefined,
    cedula: validEcuadorId(f.cedula) ? undefined : 'La cédula no es válida: revisa los 10 dígitos, el último es un verificador', nombres: f.nombres.trim().length < 2 ? 'Ingresa los nombres' : undefined, apellidos: f.apellidos.trim().length < 2 ? 'Ingresa los apellidos' : undefined, rol: f.rol ? undefined : 'Elige el rol'
  };
  async function ejecutar(fn: () => Promise<unknown>, ok: string) {
    setOcupado(true); setError('');
    try { await fn(); avisar(ok); setAccion(null); setNueva(false); void lista.recargar(); } catch (e) { setError(mensajeDe(e)); } finally { setOcupado(false); }
  }
  async function solicitar(e: FormEvent) {
    e.preventDefault(); setIntentado(true);
    if (Object.values(eF).some(Boolean)) return;
    await ejecutar(() => api('identidad', '/cuentas/solicitudes', { cuerpo: { ...f, correo: f.correo.trim().toLowerCase() } }), 'Solicitud creada. La obstetra debe aprobarla antes de que se envíe el código al correo del usuario.');
    setF({ correo: '', cedula: '', nombres: '', apellidos: '', rol: '' }); setIntentado(false);
  }
  const post = (c: any, ruta: string, ok: string) => ejecutar(() => api('identidad', `/cuentas/${c.id}/${ruta}`, { cuerpo: {} }), ok);
  const abrir = (tipo: NonNullable<Accion>['tipo'], cuenta: any) => { setAccion({ tipo, cuenta }); setError(''); setRol(''); setNombres(cuenta.nombres); setApellidos(cuenta.apellidos); };
  return <>
    <Encabezado titulo="Cuentas del consultorio" descripcion="Tú solicitas y gestionas las cuentas; la obstetra aprueba las que dan acceso clínico, y cada persona elige su propia contraseña con un código que llega a su correo."
      acciones={<Boton onClick={() => { setNueva(true); setError(''); }}><Plus size={16} aria-hidden="true" />Solicitar cuenta</Boton>} />
    {error && !nueva && !accion && <Alerta tono="peligro">{error}</Alerta>}
    <Tarjeta>{lista.cargando && !lista.datos ? <Cargando /> : !lista.datos?.length ? <Vacio titulo="No hay cuentas" /> :
      <div className="tabla-envoltura"><table className="tabla-cuentas"><caption className="solo-lectores">Cuentas</caption><thead><tr><th scope="col" className="col-persona">Persona</th><th scope="col" className="col-rol">Rol</th><th scope="col" className="col-estado">Estado</th><th scope="col" className="col-acciones">Acciones</th></tr></thead>
        <tbody>{lista.datos.map(c => { const yo = c.id === usuario?.id; return <tr key={c.id}>
          <td className="col-persona"><strong>{c.nombres} {c.apellidos}</strong>{yo && <> <Etiqueta>Tú</Etiqueta></>}<br /><small>{c.correo} · cédula {c.cedula}</small></td>
          <td>{etiquetaRol[c.rol]}</td>
          <td><Etiqueta tono={tonoEstado[c.estado]}>{etiquetaEstadoCuenta[c.estado]}</Etiqueta>
            {c.bloqueada && <> <Etiqueta tono="peligro">Bloqueada por intentos</Etiqueta></>}
            {c.solicitudPendiente && !(c.estado === 'PENDIENTE_APROBACION' && c.solicitudPendiente.tipo === 'ALTA') && <small className="nota-estado">Espera a la obstetra: {etiquetaTipoSolicitud[c.solicitudPendiente.tipo].toLowerCase()}{c.solicitudPendiente.rolPropuesto ? ` → ${etiquetaRol[c.solicitudPendiente.rolPropuesto]}` : ''}</small>}
            {c.estado === 'PENDIENTE_APROBACION' && c.solicitudPendiente?.tipo === 'ALTA' && <small className="nota-estado">Espera la aprobación de la obstetra</small>}</td>
          <td className="col-acciones"><div className="acciones">{!yo && <>
            <Boton variante="secundario" className="btn-pequeno" onClick={() => abrir('editar', c)}>Editar</Boton>
            {c.estado === 'ACTIVA' && c.rol !== 'ADMIN_TECNICO' && !c.solicitudPendiente && <Boton variante="secundario" className="btn-pequeno" onClick={() => abrir('rol', c)}>Cambiar rol</Boton>}
            {c.estado === 'PENDIENTE_ACTIVACION' && <Boton variante="secundario" className="btn-pequeno" onClick={() => void post(c, 'reenviar-activacion', 'Código reenviado al correo del usuario.')}>Reenviar código</Boton>}
            {c.bloqueada && <Boton variante="secundario" className="btn-pequeno" onClick={() => void post(c, 'desbloquear', 'Cuenta desbloqueada.')}>Desbloquear</Boton>}
            {['SUSPENDIDA', 'RECHAZADA'].includes(c.estado) && !c.solicitudPendiente && <Boton variante="secundario" className="btn-pequeno" onClick={() => abrir('reactivar', c)}>Solicitar reactivación</Boton>}
            {!['SUSPENDIDA', 'PENDIENTE_APROBACION', 'RECHAZADA'].includes(c.estado) && <Boton variante="secundario" className="btn-pequeno" onClick={() => abrir('suspender', c)}>Suspender</Boton>}</>}</div></td></tr>; })}</tbody></table></div>}</Tarjeta>

    <Dialogo abierto={nueva} titulo="Solicitar cuenta" cerrar={() => setNueva(false)} pie={<><Boton variante="secundario" onClick={() => setNueva(false)}>Cancelar</Boton><Boton cargando={ocupado} onClick={e => void solicitar(e as any)}>Enviar solicitud</Boton></>}>
      {error && <Alerta tono="peligro">{error}</Alerta>}
      <Alerta tono="info">No defines la contraseña ni ves el código: la obstetra aprueba la solicitud y el código llega solo al correo de la persona.</Alerta>
      <form className="formulario" onSubmit={e => void solicitar(e)} noValidate>
        <div className="rejilla"><Campo etiqueta="Nombres" value={f.nombres} onChange={e => setF({ ...f, nombres: e.target.value })} error={intentado ? eF.nombres : undefined} /><Campo etiqueta="Apellidos" value={f.apellidos} onChange={e => setF({ ...f, apellidos: e.target.value })} error={intentado ? eF.apellidos : undefined} /></div>
        {sugerencias.length > 0 && <div className="sugerencias" role="group" aria-label="Correos sugeridos"><span className="ayuda">Correos disponibles según el nombre (toca uno):</span>
          <div className="chips">{sugerencias.map(c => <button type="button" key={c} className="sugerencia" aria-pressed={f.correo === c} onClick={() => setF({ ...f, correo: c })}>{c}</button>)}</div></div>}
        <Campo etiqueta="Correo institucional" type="email" value={f.correo} onChange={e => setF({ ...f, correo: e.target.value })} ayuda={sugerencias.length ? `Elige uno de arriba o escribe otro que termine en @${dominio}` : `Debe terminar en @${dominio}. Escribe nombres y apellidos para ver sugerencias.`} error={intentado ? eF.correo : undefined} />
        <Campo etiqueta="Cédula" inputMode="numeric" maxLength={10} value={f.cedula} onChange={e => setF({ ...f, cedula: e.target.value.replace(/\D/g, '') })} error={intentado ? eF.cedula : undefined} />
        <Selector etiqueta="Rol" value={f.rol} onChange={e => setF({ ...f, rol: e.target.value })} opciones={ROLES_ASIGNABLES} error={intentado ? eF.rol : undefined} ayuda="Los administradores no se crean desde la aplicación." />
        <button type="submit" hidden />
      </form>
    </Dialogo>
    <Dialogo abierto={accion?.tipo === 'rol'} titulo="Solicitar cambio de rol" cerrar={() => setAccion(null)} pie={<><Boton variante="secundario" onClick={() => setAccion(null)}>Cancelar</Boton><Boton cargando={ocupado} disabled={!rol || rol === accion?.cuenta.rol} onClick={() => accion && void ejecutar(() => api('identidad', `/cuentas/${accion.cuenta.id}/rol`, { cuerpo: { rol } }), 'Solicitud enviada. El rol cambia cuando la obstetra la apruebe.')}>Enviar solicitud</Boton></>}>
      {error && <Alerta tono="peligro">{error}</Alerta>}
      <p>{accion?.cuenta.nombres} {accion?.cuenta.apellidos} · hoy es {accion && etiquetaRol[accion.cuenta.rol]}</p>
      <Selector etiqueta="Rol nuevo" value={rol} onChange={e => setRol(e.target.value)} opciones={ROLES_ASIGNABLES.filter(r => r.valor !== accion?.cuenta.rol)} />
    </Dialogo>
    <Dialogo abierto={accion?.tipo === 'editar'} titulo="Editar datos" cerrar={() => setAccion(null)} pie={<><Boton variante="secundario" onClick={() => setAccion(null)}>Cancelar</Boton><Boton cargando={ocupado} disabled={nombres.trim().length < 2 || apellidos.trim().length < 2} onClick={() => accion && void ejecutar(() => api('identidad', `/cuentas/${accion.cuenta.id}`, { metodo: 'PATCH', cuerpo: { nombres, apellidos } }), 'Datos actualizados.')}>Guardar</Boton></>}>
      {error && <Alerta tono="peligro">{error}</Alerta>}
      <Campo etiqueta="Nombres" value={nombres} onChange={e => setNombres(e.target.value)} /><Campo etiqueta="Apellidos" value={apellidos} onChange={e => setApellidos(e.target.value)} />
      <p className="ayuda">El correo y la cédula no se editan: si hay un error, crea una cuenta nueva.</p>
    </Dialogo>
    <Confirmar abierto={accion?.tipo === 'suspender'} titulo="Suspender cuenta" peligro textoConfirmar="Suspender" cargando={ocupado} cerrar={() => setAccion(null)} alConfirmar={() => accion && void post(accion.cuenta, 'suspender', 'Cuenta suspendida y sesiones cerradas.')}
      texto={<>{error && <Alerta tono="peligro">{error}</Alerta>}<p>{accion?.cuenta.nombres} {accion?.cuenta.apellidos} no podrá iniciar sesión y sus sesiones abiertas se cerrarán de inmediato. Para volver a activarla se necesita la aprobación de la obstetra.</p></>} />
    <Confirmar abierto={accion?.tipo === 'reactivar'} titulo="Solicitar reactivación" textoConfirmar="Enviar solicitud" cargando={ocupado} cerrar={() => setAccion(null)} alConfirmar={() => accion && void post(accion.cuenta, 'reactivacion', 'Solicitud enviada a la obstetra.')}
      texto={<>{error && <Alerta tono="peligro">{error}</Alerta>}<p>La obstetra debe aprobar la reactivación de {accion?.cuenta.nombres} {accion?.cuenta.apellidos}.</p></>} />
  </>;
}
