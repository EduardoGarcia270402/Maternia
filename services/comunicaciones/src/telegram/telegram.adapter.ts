import { Injectable } from '@nestjs/common';
import type { Boton } from './textos';

export type Actualizacion =
  | { updateId: number; chatId: string; privado: boolean; tipo: 'texto'; texto: string }
  | { updateId: number; chatId: string; privado: boolean; tipo: 'boton'; dato: string; callbackId: string };

/**
 * Adaptador de la Bot API de Telegram. Necesita TELEGRAM_BOT_TOKEN (TELEGRAM_API_URL solo existe para apuntar las pruebas
 * a un servidor que imita a Telegram). Sin token no hay mensajes: el estado lo dice y los envíos fallan de forma visible.
 * Los mensajes de un bot no van cifrados de extremo a extremo, por eso el contenido se limita a fecha y propósito.
 */
@Injectable()
export class TelegramAdapter {
  get configurado(): boolean { return !!this.token; }
  private get token() { return process.env.TELEGRAM_BOT_TOKEN; }
  private get base() { return process.env.TELEGRAM_API_URL || 'https://api.telegram.org'; }

  private async llamar(metodo: string, cuerpo?: object, ms = 10000): Promise<any> {
    if (!this.token) throw new Error('Bot de Telegram no configurado');
    const res = await fetch(`${this.base}/bot${this.token}/${metodo}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo ?? {}), signal: AbortSignal.timeout(ms)
    });
    const datos: any = await res.json().catch(() => ({}));
    if (!res.ok || !datos.ok) throw new Error('Telegram rechazó la solicitud');
    return datos.result;
  }

  async enviar(chatId: string, texto: string, botones?: Boton[]): Promise<'ENVIADO'> {
    await this.llamar('sendMessage', {
      chat_id: chatId, text: texto,
      ...(botones?.length ? { reply_markup: { inline_keyboard: botones.map(b => [{ text: b.texto, callback_data: b.dato }]) } } : {})
    });
    return 'ENVIADO';
  }

  async cerrarBoton(callbackId: string): Promise<void> {
    await this.llamar('answerCallbackQuery', { callback_query_id: callbackId }, 8000);
  }

  /** Deja listo el bot: sin webhook (para poder leer por sondeo) y con el menú de comandos. */
  async preparar(): Promise<void> {
    await this.llamar('deleteWebhook', { drop_pending_updates: false }, 8000);
    await this.llamar('setMyCommands', { commands: [{ command: 'ajustes', description: 'Cambiar lo que acepto recibir' }, { command: 'stop', description: 'Dejar de recibir mensajes' }] }, 8000);
  }

  async estado(): Promise<{ configurado: boolean; conectado: boolean; usuario?: string }> {
    const base = { configurado: this.configurado };
    if (!this.configurado) return { ...base, conectado: false };
    try { const yo = await this.llamar('getMe', {}, 8000); return { ...base, conectado: true, usuario: yo.username }; }
    catch { return { ...base, conectado: false }; }
  }

  async actualizaciones(desde: number): Promise<Actualizacion[]> {
    const filas: any[] = await this.llamar('getUpdates', { offset: desde, timeout: 0, allowed_updates: ['message', 'callback_query'] }, 8000);
    const salida: Actualizacion[] = [];
    for (const u of filas) {
      if (u.message?.chat?.id) salida.push({ updateId: u.update_id, chatId: String(u.message.chat.id), privado: u.message.chat.type === 'private', tipo: 'texto', texto: String(u.message.text ?? '') });
      else if (u.callback_query?.message?.chat?.id && typeof u.callback_query.data === 'string')
        salida.push({ updateId: u.update_id, chatId: String(u.callback_query.message.chat.id), privado: u.callback_query.message.chat.type === 'private', tipo: 'boton', dato: u.callback_query.data, callbackId: String(u.callback_query.id) });
      else salida.push({ updateId: u.update_id, chatId: '', privado: false, tipo: 'texto', texto: '' }); // avanza el desplazamiento aunque no se atienda
    }
    return salida;
  }
}
