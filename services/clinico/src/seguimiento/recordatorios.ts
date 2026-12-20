import { ProgramarMensaje } from '@maternia/shared';
import { formatoCita } from '../common/fechas';

/** Mensaje mínimo: solo fecha y propósito, sin datos clínicos (sección 8 del documento de requisitos). */
export function recordatorioDeCita(cita: { id: string; pacienteId: string; fecha: Date }, antelacionDias: number, ahora = new Date()): ProgramarMensaje {
  const previsto = new Date(cita.fecha.getTime() - antelacionDias * 86400000);
  return {
    clave: 'cita:' + cita.id, pacienteId: cita.pacienteId, proposito: 'RECORDATORIO',
    texto: `Recordatorio de MATERNIA: tienes una cita el ${formatoCita(cita.fecha)}.`,
    programarPara: (previsto > ahora ? previsto : ahora).toISOString()
  };
}
