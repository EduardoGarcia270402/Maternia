import { Injectable } from '@nestjs/common';
import { UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditoriaService {
  constructor(private prisma: PrismaService) {}
  registrar(actor: Pick<UsuarioToken, 'id' | 'nombre'> | null, accion: string, resumen: string) {
    return this.prisma.auditoriaComunicaciones.create({ data: { actorId: actor?.id, actorNombre: actor?.nombre ?? 'Sistema', accion, resumen } });
  }
  async listar(limite = 200) {
    const filas = await this.prisma.auditoriaComunicaciones.findMany({ orderBy: { creadoAt: 'desc' }, take: limite });
    return filas.map(f => ({ id: f.id, servicio: 'comunicaciones', actor: f.actorNombre, accion: f.accion, resumen: f.resumen, fecha: f.creadoAt }));
  }
}
