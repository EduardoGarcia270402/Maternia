const ZONA = 'America/Guayaquil';
export const fecha = (v?: string | Date | null) => {
  if (!v) return '—';
  const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T12:00:00Z') : new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric', timeZone: typeof v === 'string' && v.length === 10 ? 'UTC' : ZONA });
};
export const hora = (v?: string | Date | null) => (v ? new Date(v).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA }) : '—');
export const fechaHora = (v?: string | Date | null) => (v ? `${fecha(v)}, ${hora(v)}` : '—');
export const hoyIso = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
export const iniciales = (nombre: string) => nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('');
/** `datetime-local` entrega la hora de la persona; el consultorio trabaja en hora de Ecuador (UTC-5). */
export const localAIso = (valor: string) => new Date(valor + ':00-05:00').toISOString();
export const enDiasLocal = (dias: number, horaTexto = '09:00') => {
  const d = new Date(Date.now() - 5 * 3600000 + dias * 86400000);
  return `${d.toISOString().slice(0, 10)}T${horaTexto}`;
};
export const camposEtiqueta: Record<string, string> = {
  tipoDocumento: 'Tipo de documento', documento: 'Documento', nombres: 'Nombres', apellidos: 'Apellidos', fechaNacimiento: 'Fecha de nacimiento', telefono: 'Teléfono',
  'antecedentes.gestas': 'Gestas', 'antecedentes.partos': 'Partos', 'antecedentes.cesareas': 'Cesáreas', 'antecedentes.abortos': 'Abortos', 'antecedentes.fum': 'Última menstruación (FUM)',
  'antecedentes.grupoSanguineo': 'Grupo sanguíneo', 'antecedentes.personales': 'Antecedentes personales', 'antecedentes.familiares': 'Antecedentes familiares',
  'antecedentes.alergias': 'Alergias', 'antecedentes.observaciones': 'Observaciones', motivo: 'Motivo de la consulta', notas: 'Observaciones de la consulta'
};
export const valorLegible = (v: unknown): string => (v === null || v === undefined || v === '' ? '—' : Array.isArray(v) ? (v.length ? v.join(', ') : 'Ninguno') : /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? fecha(String(v)) : String(v));
