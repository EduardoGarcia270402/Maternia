import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { isIsoDate, ROLES, todayIso, trafficLight, UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { OutboxService } from '../outbox/outbox.service';
import { finDia, inicioDia, iso, nombreCompleto } from '../common/fechas';
import { recordatorioDeCita } from './recordatorios';

const incluirPaciente = { paciente: { select: { id: true, nombres: true, apellidos: true, numeroHistoria: true } } } as const;

@Injectable()
export class SeguimientoService {
  constructor(private prisma: PrismaService, private auditoria: AuditoriaService, private outbox: OutboxService) {}

  private futura(fechaHora: string): Date {
    const f = new Date(fechaHora);
    if (f <= new Date()) throw new BadRequestException('La cita debe ser en una fecha y hora futuras');
    return f;
  }

  private citaDto(c: any) {
    return { id: c.id, fecha: c.fecha, estado: c.estado, motivoCambio: c.motivoCambio, eventoId: c.eventoId, autor: c.autor, paciente: c.paciente && { id: c.paciente.id, nombre: nombreCompleto(c.paciente), numeroHistoria: c.paciente.numeroHistoria } };
  }

  /** RF-09: bandeja de controles próximos o vencidos. El semáforo indica tiempo, no gravedad. */
  async bandeja() {
    const hoy = todayIso();
    const eventos = await this.prisma.eventoSeguimiento.findMany({
      where: { estado: { in: ['VIGENTE', 'CONFIRMADO'] }, episodio: { estado: 'ACTIVO' } }, orderBy: { fechaClinica: 'asc' }, take: 200,
      include: { regla: true, episodio: { include: { paciente: { select: { id: true, nombres: true, apellidos: true, numeroHistoria: true } } } }, citas: { where: { estado: 'CONFIRMADA' }, orderBy: { fecha: 'asc' }, take: 1 } }
    });
    return eventos.map(e => ({
      id: e.id, estado: e.estado, fechaClinica: iso(e.fechaClinica), fechaAviso: iso(e.fechaAviso), semaforo: trafficLight(iso(e.fechaClinica)!, e.regla.avisoDias, hoy),
      paciente: { id: e.episodio.paciente.id, nombre: nombreCompleto(e.episodio.paciente), numeroHistoria: e.episodio.paciente.numeroHistoria },
      episodio: { id: e.episodio.id, tipo: e.episodio.tipo, metodo: e.episodio.metodo }, reglaVersion: e.regla.version,
      cita: e.citas[0] ? { id: e.citas[0].id, fecha: e.citas[0].fecha } : null
    }));
  }

  async deLaPaciente(pacienteId: string) {
    const [eventos, citas] = await Promise.all([
      this.prisma.eventoSeguimiento.findMany({ where: { episodio: { pacienteId } }, orderBy: { fechaClinica: 'desc' }, include: { regla: true, episodio: { select: { tipo: true, metodo: true } } } }),
      this.prisma.cita.findMany({ where: { pacienteId }, orderBy: { fecha: 'desc' }, take: 100 })
    ]);
    const hoy = todayIso();
    return {
      eventos: eventos.map(e => ({ id: e.id, estado: e.estado, episodio: e.episodio, fechaReferencia: iso(e.fechaReferencia), fechaClinica: iso(e.fechaClinica), fechaAviso: iso(e.fechaAviso), reglaVersion: e.regla.version, semaforo: ['VIGENTE', 'CONFIRMADO'].includes(e.estado) ? trafficLight(iso(e.fechaClinica)!, e.regla.avisoDias, hoy) : null })),
      citas: citas.map(c => this.citaDto(c))
    };
  }

  async agendar(eventoId: string, fechaHora: string, actor: UsuarioToken) {
    const ev = await this.prisma.eventoSeguimiento.findUnique({ where: { id: eventoId }, include: { regla: true, episodio: { include: { paciente: true } } } });
    if (!ev) throw new NotFoundException('No se encontró el control');
    if (ev.estado !== 'VIGENTE' || ev.episodio.estado !== 'ACTIVO') throw new ConflictException('Este control ya tiene cita o dejó de estar vigente');
    const fecha = this.futura(fechaHora);
    const cita = await this.prisma.$transaction(async tx => {
      const c = await tx.cita.create({ data: { pacienteId: ev.episodio.pacienteId, eventoId, fecha, autorId: actor.id, autor: actor.nombre } });
      await tx.eventoSeguimiento.update({ where: { id: eventoId }, data: { estado: 'CONFIRMADO', confirmadoPor: actor.nombre } });
      await this.outbox.programar(recordatorioDeCita(c, ev.regla.antelacionDias), tx);
      await this.auditoria.registrar(actor, 'AGENDAR_CITA', 'Cita', `Acordó una cita en la historia ${ev.episodio.paciente.numeroHistoria}`, c.id, tx);
      return c;
    });
    return { id: cita.id };
  }

  async crearSuelta(pacienteId: string, fechaHora: string, actor: UsuarioToken) {
    const p = await this.prisma.paciente.findUnique({ where: { id: pacienteId } });
    if (!p) throw new NotFoundException('No se encontró la paciente');
    const fecha = this.futura(fechaHora);
    const c = await this.prisma.cita.create({ data: { pacienteId, fecha, autorId: actor.id, autor: actor.nombre } });
    await this.auditoria.registrar(actor, 'AGENDAR_CITA', 'Cita', `Acordó una cita en la historia ${p.numeroHistoria}`, c.id);
    return { id: c.id, advertencia: 'La cita no está ligada a un control calculado, así que no se programó recordatorio.' };
  }

  private async confirmada(id: string) {
    const c = await this.prisma.cita.findUnique({ where: { id }, include: { paciente: true, evento: { include: { regla: true } } } });
    if (!c) throw new NotFoundException('No se encontró la cita');
    if (c.estado !== 'CONFIRMADA') throw new ConflictException('Solo se pueden modificar citas confirmadas');
    return c;
  }

  async reprogramar(id: string, fechaHora: string, motivo: string, actor: UsuarioToken) {
    const c = await this.confirmada(id);
    const fecha = this.futura(fechaHora);
    const nueva = await this.prisma.$transaction(async tx => {
      await tx.cita.update({ where: { id }, data: { estado: 'REPROGRAMADA', motivoCambio: motivo } });
      const n = await tx.cita.create({ data: { pacienteId: c.pacienteId, eventoId: c.eventoId, fecha, reemplazaId: id, autorId: actor.id, autor: actor.nombre } });
      await this.outbox.cancelar({ clave: 'cita:' + id, motivo: 'Cita reprogramada' }, tx);
      if (c.evento) await this.outbox.programar(recordatorioDeCita(n, c.evento.regla.antelacionDias), tx);
      await this.auditoria.registrar(actor, 'REPROGRAMAR_CITA', 'Cita', `Reprogramó una cita de la historia ${c.paciente.numeroHistoria}`, n.id, tx);
      return n;
    });
    return { id: nueva.id };
  }

  async anular(id: string, motivo: string, actor: UsuarioToken) {
    const c = await this.confirmada(id);
    await this.prisma.$transaction(async tx => {
      await tx.cita.update({ where: { id }, data: { estado: 'ANULADA', motivoCambio: motivo } });
      await this.outbox.cancelar({ clave: 'cita:' + id, motivo: 'Cita anulada' }, tx);
      if (c.eventoId) await tx.eventoSeguimiento.updateMany({ where: { id: c.eventoId, estado: 'CONFIRMADO' }, data: { estado: 'VIGENTE', confirmadoPor: null } });
      await this.auditoria.registrar(actor, 'ANULAR_CITA', 'Cita', `Anuló una cita de la historia ${c.paciente.numeroHistoria}`, id, tx);
    });
    return { ok: true };
  }

  async noAsistio(id: string, actor: UsuarioToken) {
    const c = await this.confirmada(id);
    if (c.fecha > new Date()) throw new BadRequestException('La cita aún no ocurrió');
    await this.prisma.$transaction(async tx => {
      await tx.cita.update({ where: { id }, data: { estado: 'NO_ASISTIO' } });
      if (c.eventoId) await tx.eventoSeguimiento.updateMany({ where: { id: c.eventoId, estado: 'CONFIRMADO' }, data: { estado: 'VIGENTE', confirmadoPor: null } });
      await this.auditoria.registrar(actor, 'NO_ASISTIO', 'Cita', `Registró inasistencia en la historia ${c.paciente.numeroHistoria}`, id, tx);
    });
    return { ok: true };
  }

  async citas(desde?: string, hasta?: string) {
    const d = desde ?? todayIso(), h = hasta ?? d;
    if (!isIsoDate(d) || !isIsoDate(h) || h < d) throw new BadRequestException('El rango de fechas no es válido');
    const filas = await this.prisma.cita.findMany({ where: { fecha: { gte: inicioDia(d), lt: finDia(h) } }, orderBy: { fecha: 'asc' }, take: 300, include: incluirPaciente });
    return filas.map(c => this.citaDto(c));
  }

  private conCitaFutura(b: { cita: { fecha: Date } | null }) { return !!b.cita && b.cita.fecha >= new Date(); }

  async inicio(actor: UsuarioToken) {
    const hoy = todayIso();
    const citasHoy = await this.citas(hoy, hoy);
    if (actor.rol !== ROLES.OBSTETRA) return { fecha: hoy, citasHoy, seguimiento: null };
    const bandeja = await this.bandeja();
    return {
      fecha: hoy, citasHoy,
      seguimiento: {
        vencidos: bandeja.filter(b => b.semaforo === 'ROJO' && !this.conCitaFutura(b)).length, proximos: bandeja.filter(b => b.semaforo === 'AMARILLO' && !this.conCitaFutura(b)).length,
        sinCita: bandeja.filter(b => b.estado === 'VIGENTE').length,
        destacados: bandeja.filter(b => b.semaforo !== 'VERDE' && !this.conCitaFutura(b)).slice(0, 5)
      }
    };
  }
}
