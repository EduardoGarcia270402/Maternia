import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Proposito, PROPOSITOS, UsuarioToken } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { TelegramAdapter } from '../telegram/telegram.adapter';
import { Opcion, PROPOSITOS_DE, TEXTO_VERSION } from '../telegram/textos';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const ENLACE_MINUTOS = 15;

@Injectable()
export class ContactosService {
  constructor(private prisma: PrismaService, private auditoria: AuditoriaService, private telegram: TelegramAdapter) {}

  /** Paso 1: la paciente abre el enlace en su teléfono; así el chat queda ligado a la ficha correcta sin elegirlo de una lista. */
  async crearEnlace(pacienteId: string, actor: UsuarioToken) {
    const token = randomBytes(18).toString('base64url');
    await this.prisma.enlaceVinculacion.updateMany({ where: { pacienteId, usadoAt: null }, data: { usadoAt: new Date() } }); // un solo QR vigente por paciente
    const enlace = await this.prisma.enlaceVinculacion.create({ data: { tokenHash: sha(token), pacienteId, creadoPor: actor.nombre, expiraAt: new Date(Date.now() + ENLACE_MINUTOS * 60000) } });
    const bot = (await this.telegram.estado()).usuario;
    if (!bot) throw new BadRequestException('El bot de Telegram no está conectado. Pide al administrador que revise su configuración.');
    await this.auditoria.registrar(actor, 'CREAR_ENLACE', 'Generó un enlace para vincular el Telegram de una paciente');
    return { token, url: `https://t.me/${bot}?start=${token}`, expiraAt: enlace.expiraAt };
  }

  /** La enfermera cancela: ese QR deja de servir aunque alguien lo haya fotografiado. */
  async cancelarEnlace(token: string, actor: UsuarioToken) {
    const r = await this.prisma.enlaceVinculacion.updateMany({ where: { tokenHash: sha(token), usadoAt: null }, data: { usadoAt: new Date() } });
    if (r.count) await this.auditoria.registrar(actor, 'CANCELAR_ENLACE', 'Canceló un código QR de vinculación sin usar');
    return { ok: true };
  }

  /** Paso 2: el bot (o la simulación) recibe `/start <token>`: el chat queda ligado a la ficha y espera que la paciente elija. */
  async vincular(token: string, chatId: string): Promise<{ pacienteId: string }> {
    const enlace = await this.prisma.enlaceVinculacion.findUnique({ where: { tokenHash: sha(token) } });
    if (!enlace || enlace.usadoAt || enlace.expiraAt < new Date()) throw new BadRequestException('El código QR venció o ya se usó. Pide uno nuevo en el consultorio.');
    const ocupado = await this.prisma.contacto.findUnique({ where: { chatId } });
    if (ocupado && ocupado.pacienteId !== enlace.pacienteId && ocupado.estado !== 'REVOCADO') throw new ConflictException('Este Telegram ya está asociado a otra paciente. Pide ayuda en el consultorio.');
    const datos = { chatId, estado: 'PENDIENTE_ACEPTACION' as const, verificadoAt: null, verificadoPor: null };
    await this.prisma.$transaction([
      this.prisma.contacto.upsert({ where: { pacienteId: enlace.pacienteId }, update: datos, create: { pacienteId: enlace.pacienteId, ...datos } }),
      this.prisma.enlaceVinculacion.update({ where: { id: enlace.id }, data: { usadoAt: new Date() } })
    ]);
    await this.auditoria.registrar(null, 'VINCULAR_CHAT', 'Un chat de Telegram quedó vinculado y espera que la paciente elija qué acepta recibir');
    return { pacienteId: enlace.pacienteId };
  }

  /** Paso 3: la paciente elige en Telegram. Esa elección es su consentimiento y también verifica que el teléfono es suyo (RF-13). */
  async responderConsentimiento(chatId: string, opcion: Opcion): Promise<{ propositos: Proposito[] }> {
    const c = await this.prisma.contacto.findUnique({ where: { chatId } });
    if (!c || c.estado === 'REVOCADO') throw new BadRequestException('Este chat no está vinculado a una paciente.');
    const elegidos = PROPOSITOS_DE[opcion];
    const pacienteId = c.pacienteId;
    await this.prisma.$transaction(async tx => {
      if (!elegidos.length && c.estado === 'PENDIENTE_ACEPTACION') await tx.contacto.update({ where: { pacienteId }, data: { estado: 'REVOCADO', chatId: null } });
      else if (elegidos.length) await tx.contacto.update({ where: { pacienteId }, data: { estado: 'VERIFICADO', verificadoAt: new Date(), verificadoPor: 'La paciente, desde su Telegram' } });
      for (const p of PROPOSITOS) {
        const vigente = await tx.consentimiento.findFirst({ where: { pacienteId, proposito: p, revocadoAt: null } });
        if (elegidos.includes(p) && !vigente) await tx.consentimiento.create({ data: { pacienteId, proposito: p, origen: 'PACIENTE_TELEGRAM', registradoPor: 'La paciente', textoVersion: TEXTO_VERSION } });
        if (!elegidos.includes(p) && vigente) {
          await tx.consentimiento.update({ where: { id: vigente.id }, data: { revocadoAt: new Date() } });
          await tx.mensaje.updateMany({ where: { pacienteId, proposito: p, estado: 'PROGRAMADO' }, data: { estado: 'CANCELADO', resultado: 'La paciente retiró su consentimiento' } });
        }
      }
    });
    await this.auditoria.registrar(null, elegidos.length ? 'OTORGAR_CONSENTIMIENTO' : 'REHUSAR_CONSENTIMIENTO', elegidos.length ? `La paciente aceptó desde Telegram: ${elegidos.join(', ')}` : 'La paciente decidió no recibir mensajes por Telegram');
    return { propositos: elegidos };
  }

  /** ¿Este chat ya está ligado a una paciente? Lo usa `/ajustes`. */
  async chatVinculado(chatId: string): Promise<boolean> {
    const c = await this.prisma.contacto.findUnique({ where: { chatId } });
    return !!c && c.estado !== 'REVOCADO';
  }

  async estado(pacienteId: string) {
    const [c, consentimientos] = await Promise.all([
      this.prisma.contacto.findUnique({ where: { pacienteId } }),
      this.prisma.consentimiento.findMany({ where: { pacienteId }, orderBy: { otorgadoAt: 'desc' } })
    ]);
    const vigente = (p: string) => consentimientos.find(x => x.proposito === p && !x.revocadoAt);
    return {
      contacto: c && c.estado !== 'REVOCADO' ? { estado: c.estado, verificadoAt: c.verificadoAt, verificadoPor: c.verificadoPor } : null,
      desvinculado: c?.estado === 'REVOCADO',
      consentimientos: PROPOSITOS.map(p => ({ proposito: p, vigente: !!vigente(p), otorgadoAt: vigente(p)?.otorgadoAt ?? null, origen: vigente(p)?.origen ?? null })),
      historial: consentimientos.filter(x => x.revocadoAt).map(x => ({ proposito: x.proposito, otorgadoAt: x.otorgadoAt, revocadoAt: x.revocadoAt, origen: x.origen }))
    };
  }

  private async cancelarPendientes(pacienteId: string, proposito?: Proposito) {
    await this.prisma.mensaje.updateMany({ where: { pacienteId, estado: 'PROGRAMADO', ...(proposito ? { proposito } : {}) }, data: { estado: 'CANCELADO', resultado: 'Consentimiento revocado o contacto desvinculado' } });
  }

  /** Quien atiende solo puede retirar un consentimiento (la paciente lo pidió en persona); otorgarlo es decisión de la paciente en Telegram. */
  async revocarConsentimiento(pacienteId: string, proposito: Proposito, actor: UsuarioToken) {
    const r = await this.prisma.consentimiento.updateMany({ where: { pacienteId, proposito, revocadoAt: null }, data: { revocadoAt: new Date() } });
    if (!r.count) throw new NotFoundException('No había un consentimiento vigente para ese propósito');
    await this.cancelarPendientes(pacienteId, proposito);
    await this.auditoria.registrar(actor, 'REVOCAR_CONSENTIMIENTO', `Revocó el consentimiento de ${proposito} a pedido de la paciente`);
    return { ok: true };
  }

  async desvincular(pacienteId: string, actor: UsuarioToken) {
    const c = await this.prisma.contacto.findUnique({ where: { pacienteId } });
    if (!c || c.estado === 'REVOCADO') throw new NotFoundException('La paciente no tiene un Telegram vinculado');
    await this.prisma.$transaction([
      this.prisma.contacto.update({ where: { pacienteId }, data: { estado: 'REVOCADO', chatId: null } }),
      this.prisma.consentimiento.updateMany({ where: { pacienteId, revocadoAt: null }, data: { revocadoAt: new Date() } })
    ]);
    await this.cancelarPendientes(pacienteId);
    await this.auditoria.registrar(actor, 'DESVINCULAR', 'Desvinculó el Telegram de una paciente y revocó sus consentimientos');
    return { ok: true };
  }

  /** `/stop` desde Telegram: la paciente retira su consentimiento sin intermediarios. */
  async revocarPorChat(chatId: string): Promise<boolean> {
    const c = await this.prisma.contacto.findUnique({ where: { chatId } });
    if (!c || c.estado === 'REVOCADO') return false;
    await this.prisma.consentimiento.updateMany({ where: { pacienteId: c.pacienteId, revocadoAt: null }, data: { revocadoAt: new Date(), origen: 'PACIENTE_STOP' } });
    if (c.estado === 'PENDIENTE_ACEPTACION') await this.prisma.contacto.update({ where: { pacienteId: c.pacienteId }, data: { estado: 'REVOCADO', chatId: null } });
    await this.cancelarPendientes(c.pacienteId);
    await this.auditoria.registrar(null, 'REVOCAR_CONSENTIMIENTO', 'Una paciente retiró su consentimiento escribiendo /stop');
    return true;
  }
}
