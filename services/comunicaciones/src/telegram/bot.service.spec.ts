import { BotService } from './bot.service';
import { TelegramAdapter } from './telegram.adapter';
import { OPCIONES } from './textos';

describe('BotService', () => {
  let telegram: any, contactos: any, bot: BotService;
  beforeEach(() => {
    telegram = { configurado: true, enviar: jest.fn().mockResolvedValue('ENVIADO'), cerrarBoton: jest.fn().mockResolvedValue(undefined), actualizaciones: jest.fn().mockResolvedValue([]), preparar: jest.fn().mockResolvedValue(undefined) };
    contactos = { vincular: jest.fn().mockResolvedValue({ pacienteId: 'p1' }), revocarPorChat: jest.fn().mockResolvedValue(true), chatVinculado: jest.fn().mockResolvedValue(true), responderConsentimiento: jest.fn().mockResolvedValue({ propositos: [] }), chatSimulado: jest.fn().mockResolvedValue('simulado-abc') };
    bot = new BotService(telegram, contactos);
  });

  describe('conversación', () => {
    it('/start <token> vincula el chat y pide el consentimiento con tres botones', async () => {
      const [r] = await bot.procesar('555', { tipo: 'texto', texto: '/start abc123' });
      expect(contactos.vincular).toHaveBeenCalledWith('abc123', '555');
      expect(r.texto).toMatch(/voluntario/);
      expect(r.texto).toMatch(/nunca envío diagnósticos/i);
      expect(r.botones?.map(b => b.dato)).toEqual([OPCIONES.ambos, OPCIONES.recordatorio, OPCIONES.no]);
    });
    it('si el código QR no sirve, la paciente recibe el motivo', async () => {
      contactos.vincular.mockRejectedValue(new Error('El código QR venció o ya se usó. Pide uno nuevo en el consultorio.'));
      const [r] = await bot.procesar('555', { tipo: 'texto', texto: '/start abc123' });
      expect(r.texto).toContain('venció');
      expect(r.botones).toBeUndefined();
    });
    it('/start sin código explica cómo vincularse, o da ayuda si ya está vinculada', async () => {
      contactos.chatVinculado.mockResolvedValue(false);
      expect((await bot.procesar('555', { tipo: 'texto', texto: '/start' }))[0].texto).toMatch(/código QR/);
      contactos.chatVinculado.mockResolvedValue(true);
      expect((await bot.procesar('555', { tipo: 'texto', texto: '/start' }))[0].texto).toMatch(/\/stop/);
      expect(contactos.vincular).not.toHaveBeenCalled();
    });
    it.each([['ambos', OPCIONES.ambos, /recordatorios de citas y consejos/], ['recordatorio', OPCIONES.recordatorio, /solo recordatorios/], ['no', OPCIONES.no, /no te enviaré mensajes/]])('tocar «%s» registra la decisión y la confirma', async (opcion, dato, texto) => {
      const [r] = await bot.procesar('555', { tipo: 'boton', dato });
      expect(contactos.responderConsentimiento).toHaveBeenCalledWith('555', opcion);
      expect(r.texto).toMatch(texto);
    });
    it('un botón desconocido no registra nada', async () => {
      const [r] = await bot.procesar('555', { tipo: 'boton', dato: 'consentir:todo' });
      expect(contactos.responderConsentimiento).not.toHaveBeenCalled();
      expect(r.texto).toMatch(/\/stop/);
    });
    it('/ajustes vuelve a preguntar solo si el chat está vinculado', async () => {
      expect((await bot.procesar('555', { tipo: 'texto', texto: '/ajustes' }))[0].botones).toHaveLength(3);
      contactos.chatVinculado.mockResolvedValue(false);
      expect((await bot.procesar('555', { tipo: 'texto', texto: '/ajustes' }))[0].botones).toBeUndefined();
    });
    it('/stop revoca el consentimiento y avisa; sin vínculo explica por qué', async () => {
      expect((await bot.procesar('555', { tipo: 'texto', texto: '/stop' }))[0].texto).toMatch(/ya no recibirás/);
      expect(contactos.revocarPorChat).toHaveBeenCalledWith('555');
      contactos.revocarPorChat.mockResolvedValue(false);
      expect((await bot.procesar('555', { tipo: 'texto', texto: '/stop' }))[0].texto).toMatch(/aún no está vinculado/);
    });
    it('cualquier otro texto recibe ayuda', async () => {
      expect((await bot.procesar('555', { tipo: 'texto', texto: 'hola' }))[0].texto).toMatch(/\/ajustes/);
      expect(contactos.vincular).not.toHaveBeenCalled();
    });
  });

  describe('sondeo de Telegram', () => {
    it('procesa mensajes y botones de chats privados, responde con botones y avanza el desplazamiento', async () => {
      telegram.actualizaciones.mockResolvedValueOnce([
        { updateId: 10, chatId: '1', tipo: 'texto', texto: '/start tok', privado: true },
        { updateId: 11, chatId: '-9', tipo: 'texto', texto: '/stop', privado: false },
        { updateId: 12, chatId: '1', tipo: 'boton', dato: OPCIONES.ambos, callbackId: 'cb1', privado: true },
        { updateId: 13, chatId: '', tipo: 'texto', texto: '', privado: false }
      ]);
      expect(await bot.revisar()).toBe(2);
      expect(telegram.enviar).toHaveBeenCalledWith('1', expect.stringContaining('voluntario'), expect.arrayContaining([expect.objectContaining({ dato: OPCIONES.no })]));
      expect(telegram.cerrarBoton).toHaveBeenCalledWith('cb1');
      expect(contactos.revocarPorChat).not.toHaveBeenCalled();
      await bot.revisar();
      expect(telegram.actualizaciones).toHaveBeenLastCalledWith(14);
    });
    it('tolera errores de red y de envío sin detenerse', async () => {
      telegram.actualizaciones.mockRejectedValueOnce(new Error('sin red'));
      expect(await bot.revisar()).toBe(0);
      telegram.actualizaciones.mockResolvedValueOnce([{ updateId: 1, chatId: '1', tipo: 'texto', texto: 'hola', privado: true }]);
      telegram.enviar.mockRejectedValueOnce(new Error('bloqueado'));
      expect(await bot.revisar()).toBe(1);
    });
    it('no se solapa con una revisión en curso', async () => {
      (bot as any).ocupado = true;
      expect(await bot.revisar()).toBe(0);
      expect(telegram.actualizaciones).not.toHaveBeenCalled();
    });
    it('onModuleInit solo arranca el sondeo si hay token y deja el bot preparado', async () => {
      const previo = process.env.NODE_ENV; process.env.NODE_ENV = 'production';
      telegram.configurado = false; const b = new BotService(telegram, contactos); b.onModuleInit(); expect((b as any).timer).toBeUndefined();
      telegram.configurado = true; const b2 = new BotService(telegram, contactos); b2.onModuleInit(); expect((b2 as any).timer).toBeDefined(); expect(telegram.preparar).toHaveBeenCalled(); b2.onModuleDestroy();
      telegram.preparar.mockRejectedValue(new Error('x')); const b3 = new BotService(telegram, contactos); b3.onModuleInit(); await Promise.resolve(); b3.onModuleDestroy();
      process.env.NODE_ENV = previo;
    });
  });

});

describe('TelegramAdapter', () => {
  const previo = { ...process.env };
  const respuesta = (ok: boolean, result: unknown = {}) => ({ ok, json: async () => ({ ok, result }) }) as Response;
  afterEach(() => { process.env = { ...previo }; jest.restoreAllMocks(); });
  it('sin token no hay red: el estado lo dice y enviar falla de forma visible', async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    const fetchSpy = jest.spyOn(globalThis, 'fetch');
    const a = new TelegramAdapter();
    expect(a.configurado).toBe(false);
    expect(await a.estado()).toEqual({ configurado: false, conectado: false });
    await expect(a.enviar('1', 'hola')).rejects.toThrow('no configurado');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('con token envía por la Bot API con botones y reporta el estado', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'token-de-prueba';
    const f = jest.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(true, { username: 'MaterniaBot' }));
    const a = new TelegramAdapter();
    expect(await a.enviar('1', 'hola', [{ texto: 'Sí', dato: 'si' }])).toBe('ENVIADO');
    expect(String(f.mock.calls[0][0])).toContain('/sendMessage');
    expect(JSON.parse(String(f.mock.calls[0][1]?.body)).reply_markup.inline_keyboard).toEqual([[{ text: 'Sí', callback_data: 'si' }]]);
    expect(await a.estado()).toMatchObject({ configurado: true, conectado: true, usuario: 'MaterniaBot' });
    await a.cerrarBoton('cb');
    await a.preparar();
    expect(f.mock.calls.map(c => String(c[0]).split('/').pop())).toEqual(expect.arrayContaining(['answerCallbackQuery', 'deleteWebhook', 'setMyCommands']));
  });
  it('TELEGRAM_API_URL permite apuntar a un servidor de pruebas', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 't'; process.env.TELEGRAM_API_URL = 'http://127.0.0.1:9';
    const f = jest.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(true));
    await new TelegramAdapter().enviar('1', 'x');
    expect(String(f.mock.calls[0][0])).toBe('http://127.0.0.1:9/bott/sendMessage');
  });
  it('un rechazo de Telegram o la falta de token son errores', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 'token-de-prueba';
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(false));
    const a = new TelegramAdapter();
    await expect(a.enviar('1', 'hola')).rejects.toThrow('rechazó');
    expect(await a.estado()).toMatchObject({ conectado: false });
    delete process.env.TELEGRAM_BOT_TOKEN;
    await expect(a.enviar('1', 'hola')).rejects.toThrow('no configurado');
  });
  it('actualizaciones convierte mensajes y botones, y avanza aunque no entienda el resto', async () => {
    process.env.TELEGRAM_BOT_TOKEN = 't';
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(respuesta(true, [
      { update_id: 5, message: { text: '/stop', chat: { id: 77, type: 'private' } } },
      { update_id: 6, callback_query: { id: 'c9', data: 'consentir:ambos', message: { chat: { id: 77, type: 'private' } } } },
      { update_id: 7, message: {} }
    ]));
    expect(await new TelegramAdapter().actualizaciones(0)).toEqual([
      { updateId: 5, chatId: '77', tipo: 'texto', texto: '/stop', privado: true },
      { updateId: 6, chatId: '77', tipo: 'boton', dato: 'consentir:ambos', callbackId: 'c9', privado: true },
      { updateId: 7, chatId: '', tipo: 'texto', texto: '', privado: false }
    ]);
  });
});
