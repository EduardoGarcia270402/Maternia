import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ROLES, Rol } from '@maternia/shared';
import { ReactNode } from 'react';
import { useAuth } from './auth';
import { Shell } from './Shell';
import { Cargando } from './ui/componentes';
import { Login } from './paginas/Login';
import { Activar } from './paginas/Activar';
import { Inicio } from './paginas/Inicio';
import { Pacientes } from './paginas/Pacientes';
import { PacienteNueva } from './paginas/PacienteNueva';
import { FichaLayout } from './paginas/ficha/FichaLayout';
import { Resumen } from './paginas/ficha/Resumen';
import { Antecedentes } from './paginas/ficha/Antecedentes';
import { Consultas } from './paginas/ficha/Consultas';
import { SeguimientoPaciente } from './paginas/ficha/SeguimientoPaciente';
import { Comunicacion } from './paginas/ficha/Comunicacion';
import { Historial } from './paginas/ficha/Historial';
import { Atencion } from './paginas/Atencion';
import { Seguimiento } from './paginas/Seguimiento';
import { Reglas } from './paginas/Reglas';
import { Listas } from './paginas/Listas';
import { Solicitudes } from './paginas/Solicitudes';
import { Cuentas } from './paginas/Cuentas';
import { Bitacora } from './paginas/Bitacora';
import { Bot } from './paginas/Bot';

const { OBSTETRA: O, ENFERMERIA: N, ADMIN_TECNICO: A } = ROLES;

function Protegida({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();
  if (cargando) return <div style={{ padding: 40 }}><Cargando texto="Verificando tu sesión…" /></div>;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  if (!roles.includes(usuario.rol)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  const { usuario } = useAuth();
  const con = (roles: Rol[], el: ReactNode) => <Protegida roles={roles}>{el}</Protegida>;
  return (
    <Routes>
      <Route path="/login" element={usuario ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/activar" element={<Activar />} />
      <Route element={<Protegida roles={[O, N, A]}><Shell /></Protegida>}>
        <Route index element={<Inicio />} />
        <Route path="pacientes" element={con([O, N], <Pacientes />)} />
        <Route path="pacientes/nueva" element={con([O, N], <PacienteNueva />)} />
        <Route path="pacientes/:id" element={con([O, N], <FichaLayout />)}>
          <Route index element={<Resumen />} />
          <Route path="antecedentes" element={<Antecedentes />} />
          <Route path="consultas" element={con([O], <Consultas />)} />
          <Route path="seguimiento" element={con([O], <SeguimientoPaciente />)} />
          <Route path="comunicacion" element={<Comunicacion />} />
          <Route path="historial" element={<Historial />} />
        </Route>
        <Route path="pacientes/:id/atencion" element={con([O], <Atencion />)} />
        <Route path="seguimiento" element={con([O], <Seguimiento />)} />
        <Route path="reglas" element={con([O], <Reglas />)} />
        <Route path="listas" element={con([O], <Listas />)} />
        <Route path="solicitudes" element={con([O], <Solicitudes />)} />
        <Route path="cuentas" element={con([A], <Cuentas />)} />
        <Route path="bitacora" element={con([A], <Bitacora />)} />
        <Route path="bot" element={con([A], <Bot />)} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
