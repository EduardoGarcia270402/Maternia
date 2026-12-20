import type { Proposito } from './consentimiento';
/** Orden interna Clínico → Comunicaciones. La clave es idempotente. */
export interface ProgramarMensaje {
  clave: string;
  pacienteId: string;
  proposito: Proposito;
  texto: string;
  programarPara: string; // ISO-8601
}
export interface CancelarMensaje { clave: string; motivo: string }
