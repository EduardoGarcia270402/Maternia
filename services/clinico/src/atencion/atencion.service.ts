import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { calculate, diffDays, isIsoDate, todayIso, UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { CatalogosService } from '../common/catalogos.service';
import { OutboxService } from '../outbox/outbox.service';
import { dia, finDia, inicioDia, iso } from '../common/fechas';
import { reglaVigente } from '../reglas/reglas.service';
import { recordatorioDeCita } from '../seguimiento/recordatorios';
import { CorregirConsultaDto, RegistrarAtencionDto } from './dto';

@Injectable()
export class AtencionService {
  constructor(private prisma: PrismaService, private auditoria: AuditoriaService, private catalogos: CatalogosService, private outbox: OutboxService) {}

  /** Sugerencia de próximo control con la regla vigente; no guarda nada (RN-02: sin regla no se inventa una fecha). */
  async proximoControl(pacienteId: string, episodioId: string, fecha: string) {
    if (!isIsoDate(fecha)) throw new BadRequestException('La fecha no es válida');
    const e = await this.prisma.episodio.findFirst({ where: { id: episodioId, pacienteId } });
    if (!e) throw new NotFoundException('No se encontró el episodio');
    const regla = await reglaVigente(this.prisma, e.tipo, e.metodo, fecha);
    if (!regla) return { regla: null, mensaje: 'Requiere configuración: no hay una regla vigente para este episodio. La obstetra debe crearla en Reglas.' };
    const c = calculate(fecha, regla.intervaloDias, regla.avisoDias);
    return { regla: { id: regla.id, version: regla.version, intervaloDias: regla.intervaloDias, antelacionDias: regla.antelacionDias }, fechaClinica: c.clinicalDate, fechaAviso: c.noticeDate };
  }

  async registrar(pacienteId: string, dto: RegistrarAtencionDto, actor: UsuarioToken) {
    const paciente = await this.prisma.paciente.findUnique({ where: { id: pacienteId } });
    if (!paciente) throw new NotFoundException('No se encontró la paciente');
    const episodio = await this.prisma.episodio.findFirst({ where: { id: dto.episodioId, pacienteId } });
    if (!episodio) throw new NotFoundException('No se encontró el episodio de esta paciente');
    if (episodio.estado !== 'ACTIVO') throw new ConflictException('El episodio está cerrado. Abre uno nuevo para registrar la consulta.');
    const hoy = todayIso(), ahora = new Date();
    if (!isIsoDate(dto.fecha) || dto.fecha > hoy) throw new BadRequestException('La fecha de la consulta no puede ser futura');
    if (dto.fecha < iso(episodio.inicio)!) throw new BadRequestException('La consulta no puede ser anterior al inicio del episodio');
    const motivo = await this.catalogos.etiqueta('MOTIVO_CONSULTA', dto.motivo);
    if (!motivo) throw new BadRequestException('Elige un motivo de consulta de la lista');
    const proxima = dto.proximoControl ? new Date(dto.proximoControl.fechaHora) : null;
    if (proxima && proxima <= ahora) throw new BadRequestException('La próxima cita debe ser en una fecha y hora futuras');
    if (proxima && diffDays(dto.fecha, todayIso(proxima)) > 730) throw new BadRequestException('La próxima cita está demasiado lejos');

    const regla = await reglaVigente(this.prisma, episodio.tipo, episodio.metodo, dto.fecha);
    const advertencias: string[] = [];
    if (!regla) advertencias.push('No hay una regla vigente para este episodio: no se calculó la fecha del próximo control. Créala en Reglas.');

    const resultado = await this.prisma.$transaction(async tx => {
      const consulta = await tx.consulta.create({ data: { pacienteId, episodioId: episodio.id, fecha: dia(dto.fecha), motivo, notas: dto.notas, autorId: actor.id, autor: actor.nombre } });
      const recs = [];
      for (const r of dto.recomendaciones ?? []) {
        const rec = await tx.recomendacion.create({ data: { consultaId: consulta.id, texto: r.texto, estado: r.autorizar ? 'AUTORIZADA' : 'INTERNA', autorizadaPor: r.autorizar ? actor.nombre : null, autorizadaAt: r.autorizar ? ahora : null } });
        recs.push(rec);
        if (r.autorizar) await this.outbox.programar({ clave: 'rec:' + rec.id, pacienteId, proposito: 'RECOMENDACION', texto: 'Indicación de MATERNIA: ' + rec.texto, programarPara: ahora.toISOString() }, tx);
      }
      // Citas de ese mismo día pasan a atendidas y el seguimiento anterior se cierra o se reemplaza.
      const citasDia = await tx.cita.findMany({ where: { pacienteId, estado: 'CONFIRMADA', fecha: { gte: inicioDia(dto.fecha), lt: finDia(dto.fecha) } } });
      if (citasDia.length) await tx.cita.updateMany({ where: { id: { in: citasDia.map(c => c.id) } }, data: { estado: 'ATENDIDA' } });
      const atendidos = new Set(citasDia.map(c => c.eventoId).filter(Boolean) as string[]);
      const pendientes = await tx.eventoSeguimiento.findMany({ where: { episodioId: episodio.id, estado: { in: ['VIGENTE', 'CONFIRMADO'] } }, include: { citas: { where: { estado: 'CONFIRMADA' } } } });
      for (const ev of pendientes) {
        await tx.eventoSeguimiento.update({ where: { id: ev.id }, data: { estado: atendidos.has(ev.id) ? 'CUMPLIDO' : 'REEMPLAZADO' } });
        if (!atendidos.has(ev.id)) for (const c of ev.citas) {
          await tx.cita.update({ where: { id: c.id }, data: { estado: 'ANULADA', motivoCambio: 'Reemplazada por una consulta posterior' } });
          await this.outbox.cancelar({ clave: 'cita:' + c.id, motivo: 'Reemplazada por una consulta posterior' }, tx);
        }
      }
      let eventoId: string | undefined, citaId: string | undefined;
      if (regla) {
        const c = calculate(dto.fecha, regla.intervaloDias, regla.avisoDias);
        const existente = await tx.eventoSeguimiento.findUnique({ where: { episodioId_reglaId_fechaReferencia: { episodioId: episodio.id, reglaId: regla.id, fechaReferencia: dia(dto.fecha) } } });
        const ev = existente
          ? await tx.eventoSeguimiento.update({ where: { id: existente.id }, data: { estado: 'VIGENTE', confirmadoPor: null } })
          : await tx.eventoSeguimiento.create({ data: { episodioId: episodio.id, reglaId: regla.id, fechaReferencia: dia(dto.fecha), fechaClinica: dia(c.clinicalDate), fechaAviso: dia(c.noticeDate) } });
        eventoId = ev.id;
      }
      if (proxima) {
        const cita = await tx.cita.create({ data: { pacienteId, eventoId, fecha: proxima, autorId: actor.id, autor: actor.nombre } });
        citaId = cita.id;
        if (eventoId) await tx.eventoSeguimiento.update({ where: { id: eventoId }, data: { estado: 'CONFIRMADO', confirmadoPor: actor.nombre } });
        if (regla) await this.outbox.programar(recordatorioDeCita(cita, regla.antelacionDias, ahora), tx);
        else advertencias.push('La cita quedó registrada sin recordatorio: sin regla vigente no hay antelación aprobada.');
      }
      await this.auditoria.registrar(actor, 'REGISTRAR_CONSULTA', 'Consulta', `Registró una consulta en la historia ${paciente.numeroHistoria}`, consulta.id, tx);
      return { consultaId: consulta.id, eventoId, citaId, recomendaciones: recs.length };
    });
    return { ...resultado, advertencias };
  }

  async listar(pacienteId: string) {
    const filas = await this.prisma.consulta.findMany({ where: { pacienteId }, orderBy: [{ fecha: 'desc' }, { creadoAt: 'desc' }], include: { recomendaciones: { orderBy: { creadoAt: 'asc' } }, episodio: { select: { tipo: true, metodo: true } } } });
    const correcciones = await this.prisma.correccion.groupBy({ by: ['entidadId'], where: { entidad: 'Consulta', entidadId: { in: filas.map(f => f.id) } }, _count: true });
    const mapa = new Map(correcciones.map(c => [c.entidadId, c._count]));
    return filas.map(c => ({ id: c.id, fecha: iso(c.fecha), motivo: c.motivo, notas: c.notas, autor: c.autor, episodio: c.episodio, correcciones: mapa.get(c.id) ?? 0, recomendaciones: c.recomendaciones.map(r => ({ id: r.id, texto: r.texto, estado: r.estado, autorizadaPor: r.autorizadaPor })) }));
  }

  /** RNF-02: la consulta cerrada no se sobrescribe; cada cambio guarda valor anterior, autor, fecha y motivo. */
  async corregir(id: string, dto: CorregirConsultaDto, actor: UsuarioToken) {
    const c = await this.prisma.consulta.findUnique({ where: { id }, include: { paciente: true } });
    if (!c) throw new NotFoundException('No se encontró la consulta');
    const cambios: { campo: string; anterior: string; nuevo: string }[] = [];
    let motivoNuevo = c.motivo;
    if (dto.motivo) {
      const etiqueta = await this.catalogos.etiqueta('MOTIVO_CONSULTA', dto.motivo);
      if (!etiqueta) throw new BadRequestException('Elige un motivo de consulta de la lista');
      if (etiqueta !== c.motivo) { cambios.push({ campo: 'motivo', anterior: c.motivo, nuevo: etiqueta }); motivoNuevo = etiqueta; }
    }
    if (dto.notas !== undefined && dto.notas !== c.notas) cambios.push({ campo: 'notas', anterior: c.notas, nuevo: dto.notas });
    if (!cambios.length) throw new BadRequestException('No hay cambios para guardar');
    await this.prisma.$transaction(async tx => {
      await tx.consulta.update({ where: { id }, data: { motivo: motivoNuevo, notas: dto.notas ?? c.notas } });
      await tx.correccion.createMany({ data: cambios.map(x => ({ entidad: 'Consulta', entidadId: id, campo: x.campo, anterior: x.anterior, nuevo: x.nuevo, motivo: dto.motivoCorreccion, autorId: actor.id, autor: actor.nombre })) });
      await this.auditoria.registrar(actor, 'CORREGIR_CONSULTA', 'Consulta', `Corrigió una consulta de la historia ${c.paciente.numeroHistoria}`, id, tx);
    });
    return { ok: true };
  }

  async autorizarRecomendacion(id: string, actor: UsuarioToken) {
    const r = await this.prisma.recomendacion.findUnique({ where: { id }, include: { consulta: { include: { paciente: true } } } });
    if (!r) throw new NotFoundException('No se encontró la recomendación');
    if (r.estado === 'AUTORIZADA') throw new ConflictException('La recomendación ya está autorizada');
    await this.prisma.$transaction(async tx => {
      await tx.recomendacion.update({ where: { id }, data: { estado: 'AUTORIZADA', autorizadaPor: actor.nombre, autorizadaAt: new Date() } });
      await this.outbox.programar({ clave: 'rec:' + id, pacienteId: r.consulta.pacienteId, proposito: 'RECOMENDACION', texto: 'Indicación de MATERNIA: ' + r.texto, programarPara: new Date().toISOString() }, tx);
      await this.auditoria.registrar(actor, 'AUTORIZAR_RECOMENDACION', 'Recomendacion', `Autorizó una recomendación para Telegram (historia ${r.consulta.paciente.numeroHistoria})`, id, tx);
    });
    return { ok: true };
  }
}
