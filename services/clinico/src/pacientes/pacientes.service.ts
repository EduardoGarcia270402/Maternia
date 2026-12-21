import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ageOn, documentProblem, formulaProblem, fumProblem, gestationWeeks, isIsoDate, normalizeText, probableDeliveryDate, ROLES, todayIso, UsuarioToken, CONSENTIMIENTO_DATOS_VERSION } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { CatalogosService } from '../common/catalogos.service';
import { dia, iso, nombreCompleto } from '../common/fechas';
import { CrearPacienteDto, CorregirPacienteDto, VerificarDuplicadoDto } from './dto';

export function validPhoto(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 700000) return false;
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!m) return false;
  const b = Buffer.from(m[2], 'base64');
  return m[1] === 'png' ? b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) : b[0] === 255 && b[1] === 216 && b[2] === 255;
}

const resumen = (p: any) => ({ id: p.id, numeroHistoria: p.numeroHistoria, nombre: nombreCompleto(p), documento: p.documento, tipoDocumento: p.tipoDocumento, fechaNacimiento: iso(p.fechaNacimiento) });
const primerNombre = (n: string) => normalizeText(n).split(' ')[0];
export const textoBusqueda = (p: { nombres: string; apellidos: string; documento: string; numeroHistoria: string }) => normalizeText(`${p.nombres} ${p.apellidos} ${p.documento} ${p.numeroHistoria}`);

@Injectable()
export class PacientesService {
  constructor(private prisma: PrismaService, private auditoria: AuditoriaService, private catalogos: CatalogosService) {}

  async buscar(q: string | undefined) {
    const tokens = normalizeText(q ?? '').split(' ').filter(Boolean).slice(0, 5);
    const where = tokens.length ? { AND: tokens.map(t => ({ busqueda: { contains: t } })) } : {};
    const hoy = todayIso();
    const filas = await this.prisma.paciente.findMany({ where, orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }], take: 50, include: { episodios: { where: { estado: 'ACTIVO' }, select: { tipo: true } } } });
    return filas.map(p => ({ ...resumen(p), edad: ageOn(iso(p.fechaNacimiento)!, hoy), episodioActivo: p.episodios[0]?.tipo ?? null }));
  }

  async verificarDuplicado(dto: VerificarDuplicadoDto) {
    const exacto = dto.documento ? await this.prisma.paciente.findUnique({ where: { tipoDocumento_documento: { tipoDocumento: dto.tipoDocumento, documento: dto.documento } } }) : null;
    return { exacto: exacto ? resumen(exacto) : null, similares: (await this.similares(dto, exacto?.id)).map(resumen) };
  }

  private async similares(d: { nombres?: string; apellidos?: string; fechaNacimiento?: string }, excluirId?: string) {
    if (!d.nombres || !d.apellidos || !d.fechaNacimiento || !isIsoDate(d.fechaNacimiento)) return [];
    const candidatas = await this.prisma.paciente.findMany({ where: { fechaNacimiento: dia(d.fechaNacimiento), ...(excluirId ? { id: { not: excluirId } } : {}) } });
    return candidatas.filter(p => normalizeText(p.apellidos) === normalizeText(d.apellidos!) && primerNombre(p.nombres) === primerNombre(d.nombres!));
  }

  private validarIdentificacion(d: { tipoDocumento: 'CEDULA' | 'PASAPORTE'; documento: string; fechaNacimiento: string }) {
    const problema = documentProblem(d.tipoDocumento, d.documento);
    if (problema) throw new BadRequestException(problema);
    if (!isIsoDate(d.fechaNacimiento)) throw new BadRequestException('La fecha de nacimiento no es válida');
    const edad = ageOn(d.fechaNacimiento, todayIso());
    if (edad < 10 || edad > 60) throw new BadRequestException('La edad debe estar entre 10 y 60 años');
  }

  private validarAntecedentes(a: { motivoIngreso: string; gestas: number; partos: number; cesareas: number; abortos: number; fum?: string | null }) {
    const embarazo = a.motivoIngreso === 'EMBARAZO';
    const problema = formulaProblem(a, embarazo);
    if (problema) throw new BadRequestException(problema);
    if (embarazo) {
      if (!a.fum) throw new BadRequestException('Indica la fecha de última menstruación (FUM) del embarazo actual');
      const p = isIsoDate(a.fum) ? fumProblem(a.fum, todayIso()) : 'La fecha de última menstruación no es válida';
      if (p) throw new BadRequestException(p);
    }
  }

  async crear(dto: CrearPacienteDto, actor: UsuarioToken) {
    this.validarIdentificacion(dto);
    if (dto.foto && !validPhoto(dto.foto)) throw new BadRequestException('La foto debe ser PNG o JPEG válida y pesar menos de 500 KB');
    const a = dto.antecedentes;
    this.validarAntecedentes(a);
    await this.catalogos.validar('ANTECEDENTE_PERSONAL', a.personales, 'antecedentes personales');
    await this.catalogos.validar('ANTECEDENTE_FAMILIAR', a.familiares, 'antecedentes familiares');

    const dup = await this.verificarDuplicado(dto);
    if (dup.exacto) throw new ConflictException({ message: `Ya existe una paciente con ese documento (${dup.exacto.numeroHistoria}). Abre su ficha en lugar de crear otra.`, pacienteId: dup.exacto.id, numeroHistoria: dup.exacto.numeroHistoria });
    if (dup.similares.length && !dto.confirmarDuplicado)
      throw new ConflictException({ message: 'Hay pacientes con nombres y fecha de nacimiento muy parecidos. Revísalas antes de crear una ficha nueva.', requiereConfirmacion: true, similares: dup.similares });

    const ahora = new Date(), hoy = todayIso(ahora);
    const paciente = await this.prisma.$transaction(async tx => {
      const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('historia_seq') AS n`;
      const numeroHistoria = 'HC-' + String(n).padStart(6, '0');
      const p = await tx.paciente.create({
        data: {
          numeroHistoria, busqueda: textoBusqueda({ ...dto, numeroHistoria }), tipoDocumento: dto.tipoDocumento, documento: dto.documento, nombres: dto.nombres, apellidos: dto.apellidos,
          fechaNacimiento: dia(dto.fechaNacimiento), telefono: dto.telefono, foto: dto.foto,
          consentimientoAt: ahora, consentimientoVersion: CONSENTIMIENTO_DATOS_VERSION, consentimientoPorId: actor.id, consentimientoPor: actor.nombre,
          creadoPorId: actor.id, creadoPor: actor.nombre,
          antecedentes: { create: { motivoIngreso: a.motivoIngreso, gestas: a.gestas, partos: a.partos, cesareas: a.cesareas, abortos: a.abortos, fum: a.fum ? dia(a.fum) : null, grupoSanguineo: a.grupoSanguineo, personales: a.personales, familiares: a.familiares, alergias: a.alergias, observaciones: a.observaciones ?? '' } }
        }
      });
      // El ingreso por embarazo abre su episodio; la planificación la abre la obstetra al elegir el método.
      if (a.motivoIngreso === 'EMBARAZO') await tx.episodio.create({ data: { pacienteId: p.id, tipo: 'EMBARAZO', inicio: dia(hoy), fum: dia(a.fum!), creadoPor: actor.nombre } });
      await this.auditoria.registrar(actor, 'CREAR_PACIENTE', 'Paciente', `Registró la historia ${numeroHistoria}` + (dto.confirmarDuplicado ? ' (posible duplicado confirmado: ' + dto.confirmarDuplicado + ')' : ''), p.id, tx);
      return p;
    });
    return { id: paciente.id, numeroHistoria: paciente.numeroHistoria };
  }

  async ficha(id: string, actor: UsuarioToken) {
    const p = await this.prisma.paciente.findUnique({ where: { id }, include: { antecedentes: true, episodios: { orderBy: { creadoAt: 'desc' } } } });
    if (!p) throw new NotFoundException('No se encontró la paciente');
    const hoy = todayIso();
    const activo = p.episodios.find(e => e.estado === 'ACTIVO') ?? null;
    const base = {
      ...resumen(p), nombres: p.nombres, apellidos: p.apellidos, telefono: p.telefono, foto: p.foto, edad: ageOn(iso(p.fechaNacimiento)!, hoy),
      consentimiento: { fecha: p.consentimientoAt, version: p.consentimientoVersion, registradoPor: p.consentimientoPor },
      antecedentes: p.antecedentes && { ...p.antecedentes, fum: iso(p.antecedentes.fum) },
      episodioActivo: activo && this.episodio(activo, hoy)
    };
    if (actor.rol === ROLES.ENFERMERIA) return base;
    const [ultima, proxima] = await Promise.all([
      this.prisma.consulta.findFirst({ where: { pacienteId: id }, orderBy: [{ fecha: 'desc' }, { creadoAt: 'desc' }], select: { id: true, fecha: true, motivo: true } }),
      this.prisma.cita.findFirst({ where: { pacienteId: id, estado: 'CONFIRMADA', fecha: { gte: new Date() } }, orderBy: { fecha: 'asc' } })
    ]);
    return {
      ...base, episodios: p.episodios.map(e => this.episodio(e, hoy)),
      ultimaConsulta: ultima && { id: ultima.id, fecha: iso(ultima.fecha), motivo: ultima.motivo },
      proximaCita: proxima && { id: proxima.id, fecha: proxima.fecha }
    };
  }

  private episodio(e: any, hoy: string) {
    const fum = iso(e.fum);
    return {
      id: e.id, tipo: e.tipo, estado: e.estado, inicio: iso(e.inicio), fum, metodo: e.metodo, cierreMotivo: e.cierreMotivo, cierreFecha: iso(e.cierreFecha),
      gestacion: e.tipo === 'EMBARAZO' && fum && e.estado === 'ACTIVO' ? { ...gestationWeeks(fum, hoy), fechaProbableParto: probableDeliveryDate(fum) } : null
    };
  }

  async corregir(id: string, dto: CorregirPacienteDto, actor: UsuarioToken) {
    const p = await this.prisma.paciente.findUnique({ where: { id }, include: { antecedentes: true } });
    if (!p || !p.antecedentes) throw new NotFoundException('No se encontró la paciente');
    const c = dto.cambios, ca = c.antecedentes ?? {};
    const siguiente = {
      tipoDocumento: c.tipoDocumento ?? p.tipoDocumento, documento: c.documento ?? p.documento, nombres: c.nombres ?? p.nombres, apellidos: c.apellidos ?? p.apellidos,
      fechaNacimiento: c.fechaNacimiento ?? iso(p.fechaNacimiento)!, telefono: c.telefono ?? p.telefono
    };
    const ant = p.antecedentes;
    const sigAnt = { ...ant, ...Object.fromEntries(Object.entries(ca).filter(([, v]) => v !== undefined)), fum: ca.fum ?? iso(ant.fum) } as any;
    this.validarIdentificacion(siguiente);
    this.validarAntecedentes(sigAnt);
    if (ca.personales) await this.catalogos.validar('ANTECEDENTE_PERSONAL', ca.personales, 'antecedentes personales');
    if (ca.familiares) await this.catalogos.validar('ANTECEDENTE_FAMILIAR', ca.familiares, 'antecedentes familiares');
    if (siguiente.documento !== p.documento || siguiente.tipoDocumento !== p.tipoDocumento) {
      const otro = await this.prisma.paciente.findUnique({ where: { tipoDocumento_documento: { tipoDocumento: siguiente.tipoDocumento, documento: siguiente.documento } } });
      if (otro && otro.id !== id) throw new ConflictException('Ya existe otra paciente con ese documento');
    }
    const antes: Record<string, unknown> = { tipoDocumento: p.tipoDocumento, documento: p.documento, nombres: p.nombres, apellidos: p.apellidos, fechaNacimiento: iso(p.fechaNacimiento), telefono: p.telefono };
    const cambios: { entidad: string; campo: string; anterior: unknown; nuevo: unknown }[] = [];
    for (const k of Object.keys(antes)) if (JSON.stringify((siguiente as any)[k] ?? null) !== JSON.stringify(antes[k] ?? null)) cambios.push({ entidad: 'Paciente', campo: k, anterior: antes[k] ?? null, nuevo: (siguiente as any)[k] ?? null });
    for (const k of Object.keys(ca) as (keyof typeof ca)[]) {
      const anterior = k === 'fum' ? iso(ant.fum) : (ant as any)[k];
      if ((ca as any)[k] !== undefined && JSON.stringify((ca as any)[k]) !== JSON.stringify(anterior ?? null)) cambios.push({ entidad: 'Paciente', campo: 'antecedentes.' + k, anterior: anterior ?? null, nuevo: (ca as any)[k] });
    }
    if (!cambios.length) throw new BadRequestException('No hay cambios para guardar');
    await this.prisma.$transaction(async tx => {
      await tx.paciente.update({ where: { id }, data: { busqueda: textoBusqueda({ ...siguiente, numeroHistoria: p.numeroHistoria }), tipoDocumento: siguiente.tipoDocumento, documento: siguiente.documento, nombres: siguiente.nombres, apellidos: siguiente.apellidos, fechaNacimiento: dia(siguiente.fechaNacimiento), telefono: siguiente.telefono } });
      await tx.antecedentes.update({ where: { pacienteId: id }, data: { gestas: sigAnt.gestas, partos: sigAnt.partos, cesareas: sigAnt.cesareas, abortos: sigAnt.abortos, fum: sigAnt.fum ? dia(sigAnt.fum) : null, grupoSanguineo: sigAnt.grupoSanguineo, personales: sigAnt.personales, familiares: sigAnt.familiares, alergias: sigAnt.alergias, observaciones: sigAnt.observaciones } });
      await tx.correccion.createMany({ data: cambios.map(x => ({ entidad: x.entidad, entidadId: id, campo: x.campo, anterior: x.anterior as any, nuevo: x.nuevo as any, motivo: dto.motivo, autorId: actor.id, autor: actor.nombre })) });
      await this.auditoria.registrar(actor, 'CORREGIR_PACIENTE', 'Paciente', `Corrigió ${cambios.length} dato(s) de la historia ${p.numeroHistoria}`, id, tx);
    });
    return { ok: true, cambios: cambios.length };
  }

  async historial(id: string, actor: UsuarioToken) {
    const filas = await this.prisma.correccion.findMany({ where: { OR: [{ entidad: 'Paciente', entidadId: id }, ...(actor.rol === ROLES.OBSTETRA ? [{ entidad: 'Consulta', entidadId: { in: (await this.prisma.consulta.findMany({ where: { pacienteId: id }, select: { id: true } })).map(c => c.id) } }] : [])] }, orderBy: { creadoAt: 'desc' }, take: 200 });
    return filas.map(f => ({ id: f.id, entidad: f.entidad, campo: f.campo, anterior: f.anterior, nuevo: f.nuevo, motivo: f.motivo, autor: f.autor, fecha: f.creadoAt }));
  }
}
