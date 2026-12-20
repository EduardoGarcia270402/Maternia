import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';

/** Servidor que imita la Bot API de Telegram: guarda lo que el bot envía y entrega lo que la «paciente» escribe o toca. */
export class TelegramFalso {
  private servidor!: Server;
  readonly enviados: Array<{ chat_id: string; text: string; reply_markup?: any }> = [];
  readonly llamadas: string[] = [];
  readonly botonesCerrados: string[] = [];
  private cola: any[] = [];
  private contador = 100;
  url = '';

  async iniciar() {
    this.servidor = createServer((req, res) => {
      let cuerpo = '';
      req.on('data', c => (cuerpo += c));
      req.on('end', () => {
        const metodo = (req.url ?? '').split('/').pop()!;
        const datos = cuerpo ? JSON.parse(cuerpo) : {};
        this.llamadas.push(metodo);
        let result: any = true;
        if (!/^\/botTOKEN-DE-PRUEBA\//.test(req.url ?? '')) { res.statusCode = 401; return res.end(JSON.stringify({ ok: false })); }
        if (metodo === 'getMe') result = { id: 1, is_bot: true, username: 'MaterniaPruebaBot' };
        else if (metodo === 'sendMessage') this.enviados.push(datos);
        else if (metodo === 'answerCallbackQuery') this.botonesCerrados.push(datos.callback_query_id);
        else if (metodo === 'getUpdates') { result = this.cola.filter(u => u.update_id >= (datos.offset ?? 0)); this.cola = result.slice(); }
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, result }));
      });
    });
    await new Promise<void>(ok => this.servidor.listen(0, '127.0.0.1', ok));
    this.url = `http://127.0.0.1:${(this.servidor.address() as AddressInfo).port}`;
  }
  detener() { return new Promise<void>(ok => this.servidor.close(() => ok())); }

  /** La paciente escribe algo al bot. */
  escribe(chatId: number, texto: string) { this.cola.push({ update_id: ++this.contador, message: { text: texto, chat: { id: chatId, type: 'private' } } }); }
  /** La paciente toca un botón del mensaje. */
  toca(chatId: number, dato: string) { this.cola.push({ update_id: ++this.contador, callback_query: { id: 'cb' + this.contador, data: dato, message: { chat: { id: chatId, type: 'private' } } } }); }
  ultimo() { return this.enviados[this.enviados.length - 1]; }
}
