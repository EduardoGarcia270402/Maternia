import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, mensajeDe } from '../api';
import { validarActivacion, hayErrores } from '../validaciones';
import { Alerta, Boton, Campo } from '../ui/componentes';
import { useAviso } from '../ui/Avisos';

export function Activar() {
  const [correo, setCorreo] = useState(''), [codigo, setCodigo] = useState(''), [clave, setClave] = useState(''), [repetida, setRepetida] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({}), [error, setError] = useState(''), [ocupado, setOcupado] = useState(false);
  const avisar = useAviso(), navegar = useNavigate();
  async function enviar(e: FormEvent) {
    e.preventDefault(); setError('');
    const v = validarActivacion(codigo, clave, repetida); setErrores(v);
    if (hayErrores(v)) return;
    setOcupado(true);
    try { await api('identidad', '/auth/activar', { cuerpo: { correo, codigo, contrasena: clave } }); avisar('Tu cuenta quedó activa. Ya puedes iniciar sesión.'); navegar('/login'); }
    catch (err) { setError(mensajeDe(err)); } finally { setOcupado(false); }
  }
  return <div className="acceso-forma" style={{ minHeight: '100vh' }}><div>
    <div><h1>Activar mi cuenta</h1><p style={{ color: 'var(--suave)', marginTop: 6 }}>Cuando la obstetra aprueba tu cuenta, recibes un código de 6 dígitos en tu correo institucional. Con él eliges tu propia contraseña.</p></div>
    {error && <Alerta tono="peligro">{error}</Alerta>}
    <form className="formulario" onSubmit={enviar} noValidate>
      <Campo etiqueta="Correo institucional" type="email" autoComplete="username" value={correo} onChange={e => setCorreo(e.target.value)} required />
      <Campo etiqueta="Código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, ''))} error={errores.codigo} ayuda="Vence a los 10 minutos. Si no llegó, pide al administrador que lo reenvíe." required />
      <Campo etiqueta="Contraseña nueva" type="password" autoComplete="new-password" value={clave} onChange={e => setClave(e.target.value)} error={errores.contrasena} ayuda="Mínimo 12 caracteres, con letras y números." required />
      <Campo etiqueta="Repite la contraseña" type="password" autoComplete="new-password" value={repetida} onChange={e => setRepetida(e.target.value)} error={errores.repetida} required />
      <Boton type="submit" cargando={ocupado} disabled={!correo}>Activar cuenta</Boton>
    </form>
    <p style={{ fontSize: '.9rem' }}><Link to="/login">Volver a iniciar sesión</Link></p>
  </div></div>;
}
