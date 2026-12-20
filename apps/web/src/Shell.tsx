import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import { Activity, Bot as BotIcono, CalendarCheck, FileClock, HeartPulse, ListChecks, LogOut, Menu, SlidersHorizontal, UserPlus, UsersRound, UserCog, MailCheck, type LucideIcon } from 'lucide-react';
import { ROLES, etiquetaRol } from '@maternia/shared';
import { api } from './api';
import { useAuth } from './auth';
import { CatalogosProvider } from './catalogos';
import { Avatar } from './ui/componentes';

interface Item { a: string; texto: string; icono: LucideIcon; fin?: boolean; contador?: number }

export function Shell() {
  const { usuario, cerrarSesion } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const [pendientes, setPendientes] = useState(0);
  const ubicacion = useLocation();
  useEffect(() => { setAbierto(false); window.dispatchEvent(new Event('maternia:limpiar-avisos')); }, [ubicacion.pathname]);
  const esObstetra = usuario?.rol === ROLES.OBSTETRA;
  useEffect(() => {
    if (!esObstetra) return;
    api<unknown[]>('identidad', '/solicitudes').then(s => setPendientes(s.length)).catch(() => undefined);
  }, [esObstetra, ubicacion.pathname]);
  if (!usuario) return null;

  const menus: Record<string, Item[]> = {
    OBSTETRA: [
      { a: '/', texto: 'Inicio', icono: HeartPulse, fin: true }, { a: '/pacientes', texto: 'Pacientes', icono: UsersRound },
      { a: '/seguimiento', texto: 'Seguimiento', icono: CalendarCheck }, { a: '/solicitudes', texto: 'Solicitudes de cuenta', icono: MailCheck, contador: pendientes },
      { a: '/reglas', texto: 'Reglas de seguimiento', icono: SlidersHorizontal }, { a: '/listas', texto: 'Listas de opciones', icono: ListChecks }
    ],
    ENFERMERIA: [
      { a: '/', texto: 'Inicio', icono: HeartPulse, fin: true }, { a: '/pacientes', texto: 'Pacientes', icono: UsersRound, fin: true }, { a: '/pacientes/nueva', texto: 'Registrar paciente', icono: UserPlus }
    ],
    ADMIN_TECNICO: [
      { a: '/cuentas', texto: 'Cuentas', icono: UserCog }, { a: '/bitacora', texto: 'Bitácora', icono: FileClock }, { a: '/bot', texto: 'Bot de Telegram', icono: BotIcono }
    ]
  };
  const contenido = (
    <div className="app">
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      {abierto && <button className="escudo" aria-label="Cerrar menú" onClick={() => setAbierto(false)} />}
      <aside className={'lateral' + (abierto ? ' abierto' : '')}>
        <Link to="/" className="marca"><span className="marca-icono"><Activity size={22} aria-hidden="true" /></span><span><strong>Maternia</strong><small>CLÍNICA OBSTÉTRICA</small></span></Link>
        <nav className="menu" aria-label="Navegación principal">
          {menus[usuario.rol].map(i => { const I = i.icono; return (
            <NavLink key={i.a} to={i.a} end={i.fin}><I size={19} aria-hidden="true" />{i.texto}{!!i.contador && <span className="contador" aria-label={`${i.contador} pendientes`}>{i.contador}</span>}</NavLink>); })}
        </nav>
        <div className="usuario">
          <Avatar nombre={usuario.nombre} />
          <div><strong>{usuario.nombre}</strong><small>{etiquetaRol[usuario.rol]}</small></div>
          <button className="icono" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={() => void cerrarSesion()}><LogOut size={18} /></button>
        </div>
      </aside>
      <div className="principal">
        <div className="barra"><button className="icono" aria-label="Abrir menú" aria-expanded={abierto} onClick={() => setAbierto(true)}><Menu size={22} /></button><strong>Maternia</strong></div>
        <main id="contenido" tabIndex={-1}><Outlet /></main>
        <p className="pie">Maternia · Prototipo académico · Solo datos ficticios · No sustituye el criterio profesional</p>
      </div>
    </div>
  );
  return usuario.rol === ROLES.ADMIN_TECNICO ? contenido : <CatalogosProvider>{contenido}</CatalogosProvider>;
}
