export const etiquetaRol: Record<string, string> = { OBSTETRA: 'Obstetra', ENFERMERIA: 'Enfermería', ADMIN_TECNICO: 'Administrador técnico' };
export const etiquetaEstadoCuenta: Record<string, string> = {
  PENDIENTE_APROBACION: 'Pendiente de aprobación', PENDIENTE_ACTIVACION: 'Pendiente de activación',
  ACTIVA: 'Activa', SUSPENDIDA: 'Suspendida', RECHAZADA: 'Rechazada'
};
export const etiquetaTipoSolicitud: Record<string, string> = { ALTA: 'Cuenta nueva', CAMBIO_ROL: 'Cambio de rol', REACTIVACION: 'Reactivación' };
export const etiquetaTipoEpisodio: Record<string, string> = { EMBARAZO: 'Embarazo', PLANIFICACION: 'Planificación familiar' };
export const etiquetaEstadoEpisodio: Record<string, string> = { ACTIVO: 'Activo', CERRADO: 'Cerrado' };
export const etiquetaEstadoEvento: Record<string, string> = {
  VIGENTE: 'Sin cita acordada', CONFIRMADO: 'Cita acordada', CUMPLIDO: 'Cumplido', ANULADO: 'Anulado', REEMPLAZADO: 'Reemplazado'
};
export const etiquetaEstadoCita: Record<string, string> = {
  CONFIRMADA: 'Confirmada', ATENDIDA: 'Atendida', NO_ASISTIO: 'No asistió', REPROGRAMADA: 'Reprogramada', ANULADA: 'Anulada'
};
export const etiquetaEstadoMensaje: Record<string, string> = {
  PROGRAMADO: 'Programado', ENVIADO: 'Enviado', SIMULADO: 'Simulado (no salió a Telegram)',
  FALLIDO: 'Falló el envío', CANCELADO: 'Cancelado', BLOQUEADO: 'Bloqueado'
};
export const etiquetaEstadoContacto: Record<string, string> = {
  PENDIENTE_ACEPTACION: 'Falta que la paciente elija', VERIFICADO: 'Verificado', REVOCADO: 'Desvinculado'
};
export const etiquetaProposito: Record<string, string> = { RECORDATORIO: 'Recordatorios de cita', RECOMENDACION: 'Recomendaciones' };
export const etiquetaMotivoIngreso: Record<string, string> = { EMBARAZO: 'Control de embarazo', PLANIFICACION: 'Planificación familiar' };
export const etiquetaSemaforo: Record<string, string> = { VERDE: 'Al día', AMARILLO: 'Próximo', ROJO: 'Vencido' };
export const etiquetaServicio: Record<string, string> = { identidad: 'Identidad', clinico: 'Clínico', comunicaciones: 'Comunicaciones' };
export const GRUPOS_SANGUINEOS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;
