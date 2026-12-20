import { FormEvent, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Activity, ArrowRight, Eye, EyeOff, HeartPulse, ShieldCheck, CalendarCheck, FolderHeart } from 'lucide-react';
import { useAuth } from '../auth';
import { mensajeDe } from '../api';
import { Alerta, Boton, Campo } from '../ui/componentes';

export function Login() {
  const { iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const desde = (useLocation().state as { desde?: string } | null)?.desde ?? '/';
  const [correo, setCorreo] = useState(''), [contrasena, setContrasena] = useState(''), [ver, setVer] = useState(false), [error, setError] = useState(''), [ocupado, setOcupado] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault(); setError(''); setOcupado(true);
    try { await iniciarSesion(correo, contrasena); navegar(desde, { replace: true }); }
    catch (err) { setError(mensajeDe(err)); setContrasena(''); } finally { setOcupado(false); }
  }
  return <div className="acceso">
    <section className="acceso-historia" aria-hidden="false">
      <span className="marca"><span className="marca-icono"><Activity size={22} aria-hidden="true" /></span><span><strong>Maternia</strong><small>CLÍNICA OBSTÉTRICA</small></span></span>
      <div><h2>La historia de cada paciente, lista cuando la necesitas.</h2><p>Registro, consulta y seguimiento del consultorio en un solo lugar, con los recordatorios que la obstetra autoriza.</p>
        <ul><li><FolderHeart size={18} aria-hidden="true" /> Antecedentes siempre a la mano</li><li><CalendarCheck size={18} aria-hidden="true" /> Próximos controles calculados con reglas aprobadas</li><li><ShieldCheck size={18} aria-hidden="true" /> Acceso por rol y trazabilidad</li></ul></div>
      <small style={{ color: '#f6d3e3' }}><HeartPulse size={14} aria-hidden="true" /> Prototipo académico · Datos ficticios</small>
    </section>
    <section className="acceso-forma"><div>
      <div><h1>Iniciar sesión</h1><p style={{ color: 'var(--suave)', marginTop: 6 }}>Ingresa con tu cuenta del consultorio.</p></div>
      {error && <Alerta tono="peligro">{error}</Alerta>}
      <form className="formulario" onSubmit={enviar} noValidate>
        <Campo etiqueta="Correo institucional" type="email" autoComplete="username" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="nombre@maternia.test" required />
        <div className="campo"><label htmlFor="contrasena">Contraseña<span className="req" aria-hidden="true"> *</span></label>
          <div style={{ position: 'relative' }}><input id="contrasena" type={ver ? 'text' : 'password'} autoComplete="current-password" value={contrasena} onChange={e => setContrasena(e.target.value)} required aria-required="true" style={{ paddingRight: 48 }} />
            <button type="button" className="icono" style={{ position: 'absolute', right: 4, top: 4 }} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
        <Boton type="submit" cargando={ocupado} disabled={!correo || !contrasena}>{ocupado ? 'Ingresando…' : 'Ingresar'} <ArrowRight size={17} aria-hidden="true" /></Boton>
      </form>
      <p style={{ fontSize: '.9rem' }}>¿Te aprobaron una cuenta nueva? <Link to="/activar">Activa tu cuenta con el código de tu correo</Link>.</p>
    </div></section>
  </div>;
}
