import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { fumProblem, isIsoDate, todayIso, UsuarioToken } from '@maternia/shared';
import { Prisma } from '../../generated/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { CatalogosService } from '../common/catalogos.service';
import { OutboxService } from '../outbox/outbox.service';
import { dia, iso } from '../common/fechas';
import { AbrirEpisodioDto, CerrarEpisodioDto } from './dto';

type Tx = Prisma.TransactionClient;

@Injectable()
export class EpisodiosService {
  constructor(private prisma: PrismaService, private auditoria: AuditoriaService, private catalogos: CatalogosService, private outbox: OutboxService) {}

  /** Cierra un episodio y deja sin efecto su seguimiento pendiente y los recordatorios de sus citas. */
  async cerrarEn(tx: Tx, episodio: { id: string; pacienteId: string }, motivo: string, fecha: string, actor: UsuarioToken) {
    await tx.episodio.update({ where: { id: episodio.id }, data: { estado: 'CERRADO', cierreMotivo: motivo, cierreFecha: dia(fecha), cierrePor: actor.nombre } });
    await tx.eventoSeguimiento.updateMany({ where: { episodioId: episodio.id, estado: { in: ['VIGENTE', 'CONFIRMADO'] } }, data: { estado: 'ANULADO' } });
    const citas = await tx.cita.findMany({ where: { evento: { episodioId: episodio.id }, estado: 'CONFIRMADA' } });
    for (const c of citas) {
      await tx.cita.update({ where: { id: c.id }, data: { estado: 'ANULADA', motivoCambio: 'Episodio cerrado: ' + motivo } });
      await this.outbox.cancelar({ clave: 'cita:' + c.id, motivo: 'Episodio cerrado' }, tx);
    }
  }

  async abrir(pacienteId: string, dto: AbrirEpisodioDto, actor: UsuarioToken) {
    const paciente = await this.prisma.paciente.findUnique({ where: { id: pacienteId } });
    if (!paciente) throw new NotFoundException('No se encontró la paciente');
    const hoy = todayIso();
    const inicio = dto.inicio ?? hoy;
    if (!isIsoDate(inicio) || inicio > hoy) throw new BadRequestException('La fecha de inicio no puede ser futura');
    if (dto.tipo === 'EMBARAZO') {
      if (!dto.fum) throw new BadRequestException('Indica la fecha de última menstruación (FUM)');
      const p = isIsoDate(dto.fum) ? fumProblem(dto.fum, hoy) : 'La fecha de última menstruación no es válida';
      if (p) throw new BadRequestException(p);
    } else {
      if (!dto.metodo) throw new BadRequestException('Elige el método de planificación');
      await this.catalogos.validar('METODO_PLANIFICACION', [dto.metodo], 'método de planificación');
    }
    const activo = await this.prisma.episodio.findFirst({ where: { pacienteId, estado: 'ACTIVO' } });
    if (activo) {
      if (activo.tipo === 'PLANIFICACION' && dto.tipo === 'EMBARAZO' && !dto.cerrarPlanificacion)
        throw new ConflictException({ message: 'La paciente tiene planificación familiar activa. Para registrar el embarazo se cerrará esa planificación con el motivo «Embarazo».', requiereCierre: true });
      if (!(activo.tipo === 'PLANIFICACION' && dto.tipo === 'EMBARAZO'))
        throw new ConflictException(activo.tipo === 'EMBARAZO'
          ? 'La paciente tiene un embarazo activo. Ciérralo (parto, cesárea, aborto o traslado) antes de abrir otro episodio.'
          : 'La paciente ya tiene planificación familiar activa. Ciérrala antes de abrir otra.');
    }
    const episodio = await this.prisma.$transaction(async tx => {
      if (activo) await this.cerrarEn(tx, activo, 'EMBARAZO', hoy, actor);
      const e = await tx.episodio.create({ data: { pacienteId, tipo: dto.tipo, inicio: dia(inicio), fum: dto.fum ? dia(dto.fum) : null, metodo: dto.metodo ?? null, creadoPor: actor.nombre } });
      await this.auditoria.registrar(actor, 'ABRIR_EPISODIO', 'Episodio', `Abrió un episodio en la historia ${paciente.numeroHistoria}`, e.id, tx);
      return e;
    });
    return { id: episodio.id };
  }

  async cerrar(id: string, dto: CerrarEpisodioDto, actor: UsuarioToken) {
    const e = await this.prisma.episodio.findUnique({ where: { id }, include: { paciente: true } });
    if (!e) throw new NotFoundException('No se encontró el episodio');
    if (e.estado !== 'ACTIVO') throw new ConflictException('El episodio ya está cerrado');
    const tipo = e.tipo === 'EMBARAZO' ? 'CIERRE_EMBARAZO' : 'CIERRE_PLANIFICACION';
    const etiqueta = await this.catalogos.etiqueta(tipo, dto.motivo);
    if (!etiqueta) throw new BadRequestException('Elige un motivo de cierre de la lista');
    const hoy = todayIso(), fecha = dto.fecha ?? hoy;
    if (!isIsoDate(fecha) || fecha > hoy) throw new BadRequestException('La fecha de cierre no puede ser futura');
    if (fecha < iso(e.inicio)!) throw new BadRequestException('La fecha de cierre no puede ser anterior al inicio del episodio');
    await this.prisma.$transaction(async tx => {
      await this.cerrarEn(tx, e, etiqueta, fecha, actor);
      await this.auditoria.registrar(actor, 'CERRAR_EPISODIO', 'Episodio', `Cerró un episodio en la historia ${e.paciente.numeroHistoria}`, id, tx);
    });
    return { ok: true };
  }
}
