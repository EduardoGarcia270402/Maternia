import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { TelegramAdapter } from './telegram.adapter';
import { ContactosService } from '../contactos/contactos.service';
import { AYUDA, DETENIDO, OPCIONES, Opcion, Respuesta, SIN_VINCULO, confirmacion, pedirConsentimiento } from './textos';

export type Entrada = { tipo: 'texto'; texto: string } | { tipo: 'boton'; dato: string };

/**
 * Conversación del bot: recibe lo que escribe o toca la paciente y devuelve lo que el bot responde.
 */
@Injectable()
export class BotService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(BotService.name);
  private timer?: NodeJS.Timeout;
  private offset = 0;
  private ocupado = false;
  constructor(private telegram: TelegramAdapter, private contactos: ContactosService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || !this.telegram.configurado) return;
    void this.telegram.preparar().catch(e => this.log.warn('No se pudo preparar el bot: ' + (e as Error).message));
    this.timer = setInterval(() => void this.revisar(), Number(process.env.BOT_INTERVALO_MS || 2000));
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  /** Lee lo nuevo de Telegram, lo procesa y envía las respuestas. Devuelve cuántas actualizaciones atendió. */
  async revisar(): Promise<number> {
    if (this.ocupado) return 0;
    this.ocupado = true;
    let atendidas = 0;
    try {
      for (const u of await this.telegram.actualizaciones(this.offset)) {
        this.offset = u.updateId + 1;
        if (!u.chatId || !u.privado) continue;
        const entrada: Entrada = u.tipo === 'boton' ? { tipo: 'boton', dato: u.dato } : { tipo: 'texto', texto: u.texto.trim() };
        if (u.tipo === 'boton') await this.telegram.cerrarBoton(u.callbackId).catch(() => undefined);
        for (const r of await this.procesar(u.chatId, entrada)) await this.telegram.enviar(u.chatId, r.texto, r.botones).catch(e => this.log.warn('No se pudo responder: ' + (e as Error).message));
        atendidas++;
      }
    } catch (e) { this.log.warn('No se pudo consultar a Telegram: ' + (e as Error).message); }
    finally { this.ocupado = false; }
    return atendidas;
  }

  async procesar(chatId: string, entrada: Entrada): Promise<Respuesta[]> {
    try {
      if (entrada.tipo === 'boton') return await this.alTocar(chatId, entrada.dato);
      const texto = entrada.texto;
      const inicio = /^\/start(?:\s+(\S+))?$/.exec(texto);
      if (inicio) {
        if (inicio[1]) { await this.contactos.vincular(inicio[1], chatId); return [pedirConsentimiento()]; }
        return (await this.contactos.chatVinculado(chatId)) ? [AYUDA] : [SIN_VINCULO];
      }
      if (/^\/ajustes\b/.test(texto)) return (await this.contactos.chatVinculado(chatId)) ? [pedirConsentimiento()] : [SIN_VINCULO];
      if (/^\/stop\b/.test(texto)) return (await this.contactos.revocarPorChat(chatId)) ? [DETENIDO] : [SIN_VINCULO];
      return [AYUDA];
    } catch (e) {
      return [{ texto: (e as Error).message || 'No pude completar eso. Pide ayuda en el consultorio.' }];
    }
  }

  private async alTocar(chatId: string, dato: string): Promise<Respuesta[]> {
    const opcion = (Object.keys(OPCIONES) as Opcion[]).find(k => OPCIONES[k] === dato);
    if (!opcion) return [AYUDA];
    await this.contactos.responderConsentimiento(chatId, opcion);
    return [confirmacion(opcion)];
  }
}
