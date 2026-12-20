import { config } from 'dotenv';
import { resolve } from 'node:path';
config({ path: resolve(process.cwd(), '../../.env') });
import { addDays, calculate, todayIso } from '@maternia/shared';
import { PrismaClient } from '../generated/client';
import { CATALOGOS_INICIALES } from '../src/common/catalogos.service';
import { textoBusqueda } from '../src/pacientes/pacientes.service';

const SISTEMA = '00000000-0000-0000-0000-000000000000';
const d = (iso: string) => new Date(iso + 'T00:00:00Z');

/** Solo datos ficticios. Las reglas de demostración NO son criterio clínico: la obstetra debe reemplazarlas. */
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('El seed de demostración no se ejecuta en producción');
  const db = new PrismaClient();
  for (const [tipo, items] of Object.entries(CATALOGOS_INICIALES))
    for (const i of items) await db.catalogo.upsert({ where: { tipo_codigo: { tipo: tipo as any, codigo: i.codigo } }, update: {}, create: { tipo: tipo as any, ...i } });

  const hoy = todayIso();
  const reglas = [
    { tipo: 'EMBARAZO', metodo: '', intervaloDias: 28, avisoDias: 7, antelacionDias: 2 },
    { tipo: 'PLANIFICACION', metodo: 'INYECTABLE_MENSUAL', intervaloDias: 30, avisoDias: 5, antelacionDias: 3 },
    { tipo: 'PLANIFICACION', metodo: 'INYECTABLE_TRIMESTRAL', intervaloDias: 90, avisoDias: 10, antelacionDias: 3 }
  ] as const;
  for (const r of reglas) {
    await db.regla.upsert({
      where: { tipo_metodo_version: { tipo: r.tipo, metodo: r.metodo, version: 1 } }, update: {},
      create: { ...r, version: 1, vigenteDesde: d('2026-01-01'), esDemostracion: true, creadaPorId: SISTEMA, creadaPor: 'Datos de demostración' }
    });
  }

  for (const p of await db.paciente.findMany({ where: { busqueda: '' } })) await db.paciente.update({ where: { id: p.id }, data: { busqueda: textoBusqueda(p) } });
  if (await db.paciente.count()) { console.log('Ya hay pacientes: no se agregan datos de demostración.'); await db.$disconnect(); return; }
  const base = { consentimientoAt: new Date(), consentimientoVersion: 'v1-2026-12', consentimientoPorId: SISTEMA, consentimientoPor: 'Datos de demostración', creadoPorId: SISTEMA, creadoPor: 'Datos de demostración' };
  const demo = [
    { doc: '1713175071', nombres: 'Ana Lucía', apellidos: 'Mena Ríos', nac: '1996-04-12', ant: { motivoIngreso: 'EMBARAZO', gestas: 2, partos: 1, cesareas: 0, abortos: 0, fum: addDays(hoy, -75), personales: [], familiares: ['DIABETES'], alergias: 'Ninguna conocida' } },
    { doc: '1710034065', nombres: 'Carla Beatriz', apellidos: 'Paredes Vera', nac: '1990-09-30', ant: { motivoIngreso: 'PLANIFICACION', gestas: 2, partos: 2, cesareas: 0, abortos: 0, personales: ['ASMA'], familiares: [], alergias: 'Penicilina' } },
    { doc: '1104680135', nombres: 'Daniela', apellidos: 'Ortiz Salazar', nac: '2001-01-20', ant: { motivoIngreso: 'PLANIFICACION', gestas: 0, partos: 0, cesareas: 0, abortos: 0, personales: [], familiares: [], alergias: 'Ninguna conocida' } }
  ] as const;
  for (const x of demo) {
    const [{ n }] = await db.$queryRaw<{ n: bigint }[]>`SELECT nextval('historia_seq') AS n`;
    const { fum, ...resto } = x.ant as any;
    const numeroHistoria = 'HC-' + String(n).padStart(6, '0');
    const p = await db.paciente.create({ data: { ...base, numeroHistoria, busqueda: textoBusqueda({ nombres: x.nombres, apellidos: x.apellidos, documento: x.doc, numeroHistoria }), tipoDocumento: 'CEDULA', documento: x.doc, nombres: x.nombres, apellidos: x.apellidos, fechaNacimiento: d(x.nac), antecedentes: { create: { ...resto, fum: fum ? d(fum) : null, personales: [...resto.personales], familiares: [...resto.familiares] } } } });
    if (x.ant.motivoIngreso === 'EMBARAZO') await db.episodio.create({ data: { pacienteId: p.id, tipo: 'EMBARAZO', inicio: d(addDays(hoy, -20)), fum: d(fum), creadoPor: 'Datos de demostración' } });
  }
  // Carla: planificación mensual con un control vencido para mostrar el semáforo.
  const carla = await db.paciente.findFirstOrThrow({ where: { documento: '1710034065' } });
  const ep = await db.episodio.create({ data: { pacienteId: carla.id, tipo: 'PLANIFICACION', metodo: 'INYECTABLE_MENSUAL', inicio: d(addDays(hoy, -70)), creadoPor: 'Datos de demostración' } });
  const regla = await db.regla.findFirstOrThrow({ where: { tipo: 'PLANIFICACION', metodo: 'INYECTABLE_MENSUAL', version: 1 } });
  const ref = addDays(hoy, -35), c = calculate(ref, 30, 5);
  await db.consulta.create({ data: { pacienteId: carla.id, episodioId: ep.id, fecha: d(ref), motivo: 'Control de planificación familiar', notas: 'Aplicación del método. Sin molestias (dato ficticio).', autorId: SISTEMA, autor: 'Datos de demostración' } });
  await db.eventoSeguimiento.create({ data: { episodioId: ep.id, reglaId: regla.id, fechaReferencia: d(ref), fechaClinica: d(c.clinicalDate), fechaAviso: d(c.noticeDate) } });
  await db.$disconnect();
  console.log('Datos de demostración clínicos listos.');
}
main().catch(e => { console.error(e); process.exit(1); });
