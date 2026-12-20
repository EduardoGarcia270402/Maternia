import { ageOn, documentProblem, formulaProblem, fumProblem, isIsoDate, todayIso, passwordProblem, TipoDocumento } from '@maternia/shared';

export interface Identificacion { tipoDocumento: TipoDocumento; documento: string; nombres: string; apellidos: string; fechaNacimiento: string; telefono: string }
export interface DatosAntecedentes { motivoIngreso: 'EMBARAZO' | 'PLANIFICACION' | ''; gestas: string; partos: string; cesareas: string; abortos: string; fum: string; grupoSanguineo: string; personales: string[]; familiares: string[]; alergias: string; observaciones: string }
export type Errores<T> = Partial<Record<keyof T, string>>;

export function validarIdentificacion(d: Identificacion, hoy = todayIso()): Errores<Identificacion> {
  const e: Errores<Identificacion> = {};
  const doc = documentProblem(d.tipoDocumento, d.documento); if (doc) e.documento = doc;
  if (d.nombres.trim().length < 2) e.nombres = 'Ingresa los nombres';
  if (d.apellidos.trim().length < 2) e.apellidos = 'Ingresa los apellidos';
  if (!isIsoDate(d.fechaNacimiento)) e.fechaNacimiento = 'Ingresa la fecha de nacimiento';
  else if (d.fechaNacimiento > hoy) e.fechaNacimiento = 'La fecha de nacimiento no puede ser futura';
  else { const edad = ageOn(d.fechaNacimiento, hoy); if (edad < 10 || edad > 60) e.fechaNacimiento = 'La edad debe estar entre 10 y 60 años'; }
  if (d.telefono && !/^[0-9+ ]{7,15}$/.test(d.telefono)) e.telefono = 'Usa solo números (7 a 15 dígitos)';
  return e;
}

export function validarAntecedentes(a: DatosAntecedentes, hoy = todayIso()): Errores<DatosAntecedentes> {
  const e: Errores<DatosAntecedentes> = {};
  if (!a.motivoIngreso) e.motivoIngreso = 'Elige el motivo de ingreso';
  const nums = { gestas: a.gestas, partos: a.partos, cesareas: a.cesareas, abortos: a.abortos };
  for (const [k, v] of Object.entries(nums)) if (!/^\d{1,2}$/.test(v)) (e as any)[k] = 'Ingresa un número (0 si ninguno)';
  if (!Object.keys(e).length || !['gestas', 'partos', 'cesareas', 'abortos'].some(k => (e as any)[k])) {
    const p = formulaProblem({ gestas: +a.gestas, partos: +a.partos, cesareas: +a.cesareas, abortos: +a.abortos }, a.motivoIngreso === 'EMBARAZO');
    if (p) e.gestas = p;
  }
  if (a.motivoIngreso === 'EMBARAZO') {
    if (!a.fum) e.fum = 'Indica la fecha de última menstruación';
    else { const p = fumProblem(a.fum, hoy); if (p) e.fum = p; }
  }
  if (a.alergias.trim().length < 2) e.alergias = 'Indica las alergias o escribe «Ninguna conocida»';
  return e;
}

export function validarActivacion(codigo: string, contrasena: string, repetida: string) {
  const e: Record<string, string> = {};
  if (!/^\d{6}$/.test(codigo)) e.codigo = 'El código tiene 6 dígitos';
  const p = passwordProblem(contrasena); if (p) e.contrasena = p;
  else if (contrasena !== repetida) e.repetida = 'Las contraseñas no coinciden';
  return e;
}
export const hayErrores = (e: object) => Object.keys(e).length > 0;
