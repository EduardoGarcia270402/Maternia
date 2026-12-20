import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { CancelarMensaje, ProgramarMensaje, PROPOSITOS, Proposito, UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { TelegramAdapter } from '../telegram/telegram.adapter';

export const MAX_INTENTOS_ENVIO = 3;

@Injectable()
export class MensajesService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(MensajesService.name);
  private timer?: NodeJS.Timeout;
  private ocupado = false;
  constructor(private prisma: PrismaService, private auditoria: AuditoriaService, private telegram: TelegramAdapter) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.procesar(), Number(process.env.PLANIFICADOR_INTERVALO_MS || 30000));
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /** RN-05 y RNF-03: contacto verificado + consentimiento vigente del propósito. Se comprueba al programar y otra vez al enviar. */
  async puedeEnviar(pacienteId: string, proposito: Proposito): Promise<{ ok: true; chatId: string } | { ok: false; motivo: string }> {
    const c = await this.prisma.contacto.findUnique({ where: { pacienteId } });
    if (!c || c.estado !== 'VERIFICADO' || !c.chatId) return { ok: false, motivo: 'La paciente no tiene un contacto de Telegram verificado' };
    const consentimiento = await this.prisma.consentimiento.findFirst({ where: { pacienteId, proposito, revocadoAt: null } });
    if (!consentimiento) return { ok: false, motivo: 'La paciente no tiene consentimiento vigente para ' + (proposito === 'RECORDATORIO' ? 'recordatorios' : 'recomendaciones') };
    return { ok: true, chatId: c.chatId };
  }

  async programar(msg: ProgramarMensaje) {
    if (!PROPOSITOS.includes(msg.proposito)) throw new BadRequestException('Propósito inválido');
    const cuando = new Date(msg.programarPara);
    if (!msg.clave || Number.isNaN(cuando.getTime())) throw new BadRequestException('Orden de mensaje inválida');
    if (!msg.texto?.trim() || msg.texto.length > 1000) throw new BadRequestException('El texto del mensaje es inválido');
    const previo = await this.prisma.mensaje.findUnique({ where: { clave: msg.clave } });
    if (previo) return { id: previo.id, estado: previo.estado, repetido: true };
    const permiso = await this.puedeEnviar(msg.pacienteId, msg.proposito);
    const m = await this.prisma.mensaje.create({
      data: { clave: msg.clave, pacienteId: msg.pacienteId, proposito: msg.proposito, texto: msg.texto, programadoPara: cuando, estado: permiso.ok ? 'PROGRAMADO' : 'BLOQUEADO', resultado: permiso.ok ? null : permiso.motivo }
    });
    if (!permiso.ok) await this.auditoria.registrar(null, 'ENVIO_BLOQUEADO', `Se bloqueó un mensaje de ${msg.proposito}: ${permiso.motivo}`);
    return { id: m.id, estado: m.estado, repetido: false };
  }

  async cancelar(c: CancelarMensaje) {
    const r = await this.prisma.mensaje.updateMany({ where: { clave: c.clave, estado: 'PROGRAMADO' }, data: { estado: 'CANCELADO', resultado: c.motivo } });
    return { cancelados: r.count };
  }

  /** Planificador: envía lo que ya venció, con tres intentos y espera creciente. */
  async procesar(ahora = new Date()): Promise<number> {
    if (this.ocupado) return 0;
    this.ocupado = true;
    let enviados = 0;
    try {
      const vencidos = await this.prisma.mensaje.findMany({ where: { estado: 'PROGRAMADO', programadoPara: { lte: ahora }, OR: [{ proximoIntento: null }, { proximoIntento: { lte: ahora } }] }, orderBy: { programadoPara: 'asc' }, take: 20 });
      for (const m of vencidos) {
        const permiso = await this.puedeEnviar(m.pacienteId, m.proposito);
        if (!permiso.ok) { await this.prisma.mensaje.update({ where: { id: m.id }, data: { estado: 'BLOQUEADO', resultado: permiso.motivo } }); continue; }
        try {
          const estado = await this.telegram.enviar(permiso.chatId, m.texto);
          await this.prisma.mensaje.update({ where: { id: m.id }, data: { estado, enviadoAt: ahora, intentos: m.intentos + 1, resultado: 'Telegram confirmó el envío' } });
          await this.auditoria.registrar(null, 'ENVIO', `Mensaje de ${m.proposito} enviado`);
          enviados++;
        } catch {
          const intentos = m.intentos + 1;
          const definitivo = intentos >= MAX_INTENTOS_ENVIO;
          await this.prisma.mensaje.update({ where: { id: m.id }, data: { intentos, estado: definitivo ? 'FALLIDO' : 'PROGRAMADO', resultado: definitivo ? 'Telegram no confirmó el envío tras ' + intentos + ' intentos' : 'Intento ' + intentos + ' fallido', proximoIntento: new Date(ahora.getTime() + 2 ** intentos * 60000) } });
          if (definitivo) { this.log.warn('Mensaje ' + m.id + ' fallido'); await this.auditoria.registrar(null, 'ENVIO_FALLIDO', `Mensaje de ${m.proposito} no pudo enviarse`); }
        }
      }
    } catch (e) {
      // Una caída de la base de datos no debe tumbar el servicio: se reintenta en el siguiente ciclo.
      this.log.warn('No se pudo ejecutar el planificador: ' + (e as Error).message.split('\n').pop());
    } finally { this.ocupado = false; }
    return enviados;
  }

  async deLaPaciente(pacienteId: string) {
    const filas = await this.prisma.mensaje.findMany({ where: { pacienteId }, orderBy: { creadoAt: 'desc' }, take: 50 });
    return filas.map(m => ({ id: m.id, proposito: m.proposito, texto: m.texto, estado: m.estado, programadoPara: m.programadoPara, enviadoAt: m.enviadoAt, resultado: m.resultado }));
  }

  /** Lo que la obstetra debe atender: envíos fallidos o bloqueados recientes (RN-05: contacto alternativo). */
  async requierenAtencion() {
    const desde = new Date(Date.now() - 14 * 86400000);
    const filas = await this.prisma.mensaje.findMany({ where: { estado: { in: ['FALLIDO', 'BLOQUEADO'] }, creadoAt: { gte: desde } }, orderBy: { creadoAt: 'desc' }, take: 50 });
    return filas.map(m => ({ id: m.id, pacienteId: m.pacienteId, proposito: m.proposito, estado: m.estado, resultado: m.resultado, programadoPara: m.programadoPara }));
  }

  async reintentar(id: string, actor: UsuarioToken) {
    const m = await this.prisma.mensaje.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('No se encontró el mensaje');
    if (m.estado !== 'FALLIDO' && m.estado !== 'BLOQUEADO') throw new ConflictException('Solo se reintentan mensajes fallidos o bloqueados');
    await this.prisma.mensaje.update({ where: { id }, data: { estado: 'PROGRAMADO', intentos: 0, proximoIntento: null, resultado: null, programadoPara: m.programadoPara < new Date() ? new Date() : m.programadoPara } });
    await this.auditoria.registrar(actor, 'REINTENTAR_ENVIO', `Pidió reintentar un mensaje de ${m.proposito}`);
    return { ok: true };
  }
}
