import { Injectable } from '@nestjs/common';
import { UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';

/** La bitácora guarda quién hizo qué sobre qué historia; nunca texto clínico (RF-15). */
@Injectable()
export class AuditoriaService {
  constructor(private prisma: PrismaService) {}
  registrar(actor: Pick<UsuarioToken, 'id' | 'nombre'> | null, accion: string, entidad: string, resumen: string, entidadId?: string, tx: Pick<PrismaService, 'auditoriaClinica'> = this.prisma) {
    return tx.auditoriaClinica.create({ data: { actorId: actor?.id, actorNombre: actor?.nombre ?? 'Sistema', accion, entidad, entidadId, resumen } });
  }
  async listar(limite = 200) {
    const filas = await this.prisma.auditoriaClinica.findMany({ orderBy: { creadoAt: 'desc' }, take: limite });
    return filas.map(f => ({ id: f.id, servicio: 'clinico', actor: f.actorNombre, accion: f.accion, resumen: f.resumen, fecha: f.creadoAt }));
  }
}
