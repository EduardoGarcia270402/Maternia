import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { addDays, calculate, todayIso, UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { CatalogosService } from '../common/catalogos.service';
import { dia, iso } from '../common/fechas';
import { CrearReglaDto, ReglaDto } from './dto';

type ClienteBD = Pick<PrismaService, 'regla'>;
export interface ResultadoCaso { fechaReferencia: string; esperada: string; calculada: string; avisoCalculado: string; coincide: boolean }

/** RN-13: la regla se elige sola según el tipo y el método del episodio. */
export async function reglaVigente(db: ClienteBD, tipo: 'EMBARAZO' | 'PLANIFICACION', metodo: string | null | undefined, fecha: string) {
  return db.regla.findFirst({
    where: { tipo, metodo: tipo === 'PLANIFICACION' ? (metodo ?? '') : '', vigenteDesde: { lte: dia(fecha) }, OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: dia(fecha) } }] },
    orderBy: { version: 'desc' }
  });
}

@Injectable()
export class ReglasService {
  constructor(private prisma: PrismaService, private auditoria: AuditoriaService, private catalogos: CatalogosService) {}

  async listar() {
    const hoy = todayIso();
    const filas = await this.prisma.regla.findMany({ orderBy: [{ tipo: 'asc' }, { metodo: 'asc' }, { version: 'desc' }] });
    const etiquetas = (await this.catalogos.todos()).METODO_PLANIFICACION ?? [];
    return filas.map(r => {
      const desde = iso(r.vigenteDesde)!, hasta = iso(r.vigenteHasta);
      return {
        id: r.id, tipo: r.tipo, metodo: r.metodo || null, metodoEtiqueta: etiquetas.find(x => x.codigo === r.metodo)?.etiqueta ?? null, version: r.version,
        intervaloDias: r.intervaloDias, avisoDias: r.avisoDias, antelacionDias: r.antelacionDias, vigenteDesde: desde, vigenteHasta: hasta,
        estado: desde > hoy ? 'PROGRAMADA' : !hasta || hasta >= hoy ? 'VIGENTE' : 'CERRADA',
        casos: r.casos, esDemostracion: r.esDemostracion, creadaPor: r.creadaPor
      };
    });
  }

  simular(dto: ReglaDto): { resultados: ResultadoCaso[]; todosCoinciden: boolean } {
    const resultados = (dto.casos ?? []).map(c => {
      let r: { clinicalDate: string; noticeDate: string };
      try { r = calculate(c.fechaReferencia, dto.intervaloDias, dto.avisoDias); } catch { throw new BadRequestException('Un caso de referencia tiene una fecha inválida'); }
      return { fechaReferencia: c.fechaReferencia, esperada: c.fechaClinicaEsperada, calculada: r.clinicalDate, avisoCalculado: r.noticeDate, coincide: r.clinicalDate === c.fechaClinicaEsperada && (!c.fechaAvisoEsperada || r.noticeDate === c.fechaAvisoEsperada) };
    });
    return { resultados, todosCoinciden: resultados.every(x => x.coincide) };
  }

  private async normalizar(dto: ReglaDto) {
    if (dto.avisoDias > dto.intervaloDias) throw new BadRequestException('El aviso no puede ser mayor que el intervalo');
    let metodo = '';
    if (dto.tipo === 'PLANIFICACION') {
      if (!dto.metodo) throw new BadRequestException('Elige el método de planificación al que aplica la regla');
      await this.catalogos.validar('METODO_PLANIFICACION', [dto.metodo], 'método de planificación');
      metodo = dto.metodo;
    } else if (dto.metodo) throw new BadRequestException('La regla de embarazo no lleva método');
    return metodo;
  }

  async crear(dto: CrearReglaDto, actor: UsuarioToken) {
    const metodo = await this.normalizar(dto);
    const { resultados, todosCoinciden } = this.simular(dto);
    if (!todosCoinciden) throw new UnprocessableEntityException({ message: `${resultados.filter(x => !x.coincide).length} caso(s) de referencia no coinciden con el cálculo. Corrige la regla o los casos.`, resultados });
    const ultima = await this.prisma.regla.findFirst({ where: { tipo: dto.tipo, metodo }, orderBy: { version: 'desc' } });
    if (ultima && dto.vigenteDesde <= iso(ultima.vigenteDesde)!) throw new BadRequestException('La nueva versión debe comenzar después de la versión anterior (' + iso(ultima.vigenteDesde) + ')');
    const regla = await this.prisma.$transaction(async tx => {
      if (ultima) await tx.regla.update({ where: { id: ultima.id }, data: { vigenteHasta: dia(addDays(dto.vigenteDesde, -1)) } });
      const r = await tx.regla.create({ data: { tipo: dto.tipo, metodo, version: (ultima?.version ?? 0) + 1, intervaloDias: dto.intervaloDias, avisoDias: dto.avisoDias, antelacionDias: dto.antelacionDias, vigenteDesde: dia(dto.vigenteDesde), casos: (dto.casos ?? []) as any, creadaPorId: actor.id, creadaPor: actor.nombre } });
      await this.auditoria.registrar(actor, 'CREAR_REGLA', 'Regla', `Aprobó la regla de ${dto.tipo === 'EMBARAZO' ? 'embarazo' : 'planificación (' + metodo + ')'} versión ${r.version}`, r.id, tx);
      return r;
    });
    return { id: regla.id, version: regla.version };
  }
}
