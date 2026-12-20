import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { CancelarMensaje, ProgramarMensaje } from '@maternia/shared';
import { llamarInterno } from '@maternia/shared/nest';
import { PrismaService } from '../prisma/prisma.service';

type Tx = Pick<PrismaService, 'outbox'>;
const MAX_INTENTOS = 8;

/**
 * Patrón outbox: la orden hacia Comunicaciones se guarda en la misma transacción que la cita o la
 * recomendación, y un proceso la entrega con reintentos. La clave idempotente evita duplicados (RN-04).
 */
@Injectable()
export class OutboxService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(OutboxService.name);
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.OUTBOX_DESACTIVADO === '1') return;
    this.timer = setInterval(() => void this.procesar(), Number(process.env.OUTBOX_INTERVALO_MS || 5000));
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  programar(msg: ProgramarMensaje, tx: Tx = this.prisma) {
    return tx.outbox.create({ data: { operacion: 'PROGRAMAR', clave: msg.clave, payload: msg as any } });
  }
  cancelar(msg: CancelarMensaje, tx: Tx = this.prisma) {
    return tx.outbox.create({ data: { operacion: 'CANCELAR', clave: msg.clave, payload: msg as any } });
  }

  async procesar(ahora = new Date()): Promise<number> {
    if (this.ocupado) return 0;
    this.ocupado = true;
    let hechos = 0;
    try {
      const base = process.env.COMUNICACIONES_URL || 'http://localhost:3003/api/comunicaciones';
      const pendientes = await this.prisma.outbox.findMany({ where: { estado: 'PENDIENTE', proximoIntento: { lte: ahora } }, orderBy: { creadoAt: 'asc' }, take: 20 });
      const conFallo = new Set<string>();
      for (const o of pendientes) {
        if (conFallo.has(o.clave)) continue; // mantiene el orden de las órdenes de una misma clave
        try {
          await llamarInterno('clinico', base + '/interno/mensajes' + (o.operacion === 'CANCELAR' ? '/cancelar' : ''), 'POST', o.payload);
          await this.prisma.outbox.update({ where: { id: o.id }, data: { estado: 'ENVIADO', procesadoAt: new Date(), intentos: { increment: 1 }, ultimoError: null } });
          hechos++;
        } catch (e) {
          const intentos = o.intentos + 1;
          const fallido = intentos >= MAX_INTENTOS;
          await this.prisma.outbox.update({ where: { id: o.id }, data: { intentos, ultimoError: (e as Error).message.slice(0, 200), estado: fallido ? 'FALLIDO' : 'PENDIENTE', proximoIntento: new Date(ahora.getTime() + Math.min(2 ** intentos, 300) * 1000) } });
          if (fallido) this.log.error(`Orden ${o.id} (${o.operacion}) agotó los reintentos`);
          conFallo.add(o.clave);
        }
      }
    } catch (e) {
      // Una caída de la base de datos no debe tumbar el servicio: se reintenta en el siguiente ciclo.
      this.log.warn('No se pudo procesar la cola de envíos: ' + (e as Error).message.split('\n').pop());
    } finally { this.ocupado = false; }
    return hechos;
  }
}
