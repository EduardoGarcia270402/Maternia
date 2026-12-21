import { Injectable } from '@nestjs/common';
import { UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditoriaService {
  constructor(private prisma: PrismaService) {}
  registrar(actor: Pick<UsuarioToken, 'id' | 'nombre'> | null, accion: string, resumen: string, objetivo?: string) {
    return this.prisma.auditoriaAcceso.create({
      data: { actorId: actor?.id, actorNombre: actor?.nombre ?? 'Sistema', accion, resumen, objetivo }
    });
  }
  listar(limite = 200) { return this.prisma.auditoriaAcceso.findMany({ orderBy: { creadoAt: 'desc' }, take: limite }); }
}
