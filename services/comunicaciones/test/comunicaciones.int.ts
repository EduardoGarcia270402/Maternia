import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp, firmarTokenInterno } from '@maternia/shared/nest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { MensajesService } from '../src/mensajes/mensajes.service';
import { BotService } from '../src/telegram/bot.service';
import { cookie, tokenDe } from './sesiones';
import { TelegramFalso } from './telegram-falso';

const pacienteId = randomUUID();
const otraPaciente = randomUUID();
const chat = 424242;

/**
 * El servicio corre con el bot en serio (mismo código HTTP y de sondeo); lo único falso es el servidor de Telegram,
 * que imita getMe, getUpdates, sendMessage con botones y answerCallbackQuery sin salir a internet.
 */
describe('Comunicaciones y bot de Telegram (integración HTTP con PostgreSQL)', () => {
  const falso = new TelegramFalso();
  let app: INestApplication, prisma: PrismaService, bot: BotService;
  const user = (m: 'get' | 'post', url: string, rol: 'OBSTETRA' | 'ENFERMERIA' | 'ADMIN_TECNICO', cuerpo?: object) => {
    const r = (request(app.getHttpServer()) as any)[m]('/api/comunicaciones' + url).set('Cookie', cookie(rol));
    return cuerpo ? r.send(cuerpo) : r;
  };
  const interno = (url: string, cuerpo: object) => request(app.getHttpServer()).post('/api/comunicaciones/interno/' + url).set('Authorization', 'Bearer ' + firmarTokenInterno('clinico')).send(cuerpo);
  const orden = (clave: string, proposito = 'RECORDATORIO', programarPara = new Date(Date.now() + 3600000).toISOString()) => ({ clave, pacienteId, proposito, texto: 'Recordatorio de MATERNIA: tienes una cita.', programarPara });
  const comunicacion = async (rol: 'OBSTETRA' | 'ENFERMERIA' = 'ENFERMERIA') => (await user('get', `/pacientes/${pacienteId}/comunicacion`, rol).expect(200)).body;
  const qr = async (id = pacienteId) => (await user('post', '/vinculaciones', 'ENFERMERIA', { pacienteId: id }).expect(201)).body;

  beforeAll(async () => {
    await falso.iniciar();
    process.env.INTERNAL_SECRET = process.env.INTERNAL_SECRET || 'c'.repeat(64);
    Object.assign(process.env, { TELEGRAM_BOT_TOKEN: 'TOKEN-DE-PRUEBA', TELEGRAM_API_URL: falso.url });
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configurarApp(app, 'api/comunicaciones'); await app.init();
    prisma = app.get(PrismaService); bot = app.get(BotService);
  });
  afterAll(async () => {
    for (const id of [pacienteId, otraPaciente]) {
      await prisma.mensaje.deleteMany({ where: { pacienteId: id } });
      await prisma.consentimiento.deleteMany({ where: { pacienteId: id } });
      await prisma.enlaceVinculacion.deleteMany({ where: { pacienteId: id } });
      await prisma.contacto.deleteMany({ where: { pacienteId: id } });
    }
    await app.close(); await falso.detener();
    delete process.env.TELEGRAM_API_URL;
  });

  it('las rutas internas solo aceptan el token entre servicios; los usuarios no pueden programar mensajes', async () => {
    const url = '/api/comunicaciones/interno/mensajes';
    await request(app.getHttpServer()).post(url).send(orden('x')).expect(401);
    await request(app.getHttpServer()).post(url).set('Cookie', cookie('OBSTETRA')).send(orden('x')).expect(401);
    await request(app.getHttpServer()).post(url).set('Authorization', 'Bearer ' + tokenDe('OBSTETRA')).send(orden('x')).expect(401);
    await user('post', '/vinculaciones', 'ADMIN_TECNICO', { pacienteId }).expect(403);
    await user('get', '/pacientes/' + pacienteId + '/comunicacion', 'ADMIN_TECNICO').expect(403);
    await user('get', '/auditoria', 'OBSTETRA').expect(403);
    await user('get', '/auditoria', 'ADMIN_TECNICO').expect(200);
  });

  it('el estado del bot muestra la conexión; con un token equivocado Telegram rechaza y no se generan QR', async () => {
    expect((await user('get', '/bot/estado', 'ADMIN_TECNICO').expect(200)).body).toEqual({ configurado: true, conectado: true, usuario: 'MaterniaPruebaBot' });
    process.env.TELEGRAM_BOT_TOKEN = 'otro-token';
    expect((await user('get', '/bot/estado', 'ADMIN_TECNICO').expect(200)).body).toMatchObject({ configurado: true, conectado: false });
    await user('post', '/vinculaciones', 'ENFERMERIA', { pacienteId }).expect(400);
    delete process.env.TELEGRAM_BOT_TOKEN;
    expect((await user('get', '/bot/estado', 'ADMIN_TECNICO').expect(200)).body).toEqual({ configurado: false, conectado: false });
    process.env.TELEGRAM_BOT_TOKEN = 'TOKEN-DE-PRUEBA';
  });

  it('sin vinculación ni consentimiento el mensaje se bloquea y queda registrado el motivo (RNF-03)', async () => {
    const r = await interno('mensajes', orden('cita:bloqueada')).expect(200);
    expect(r.body.estado).toBe('BLOQUEADO');
    const lista = (await user('get', '/mensajes/atencion', 'OBSTETRA').expect(200)).body;
    expect(lista.find((m: any) => m.id === r.body.id).resultado).toMatch(/contacto de Telegram verificado/);
    await user('get', '/mensajes/atencion', 'ENFERMERIA').expect(403);
  });

  it('QR → la paciente escanea, ve los términos con botones y acepta solo recordatorios; el personal no puede consentir por ella', async () => {
    const e = await qr();
    expect(e.url).toBe(`https://t.me/MaterniaPruebaBot?start=${e.token}`);
    const otro = await qr(); // un QR nuevo anula el anterior
    await user('post', `/vinculaciones/${otro.token}/cancelar`, 'ENFERMERIA').expect(200); // y cancelar deja sin efecto el nuevo
    falso.escribe(chat, `/start ${e.token}`); falso.escribe(chat, `/start ${otro.token}`);
    expect(await bot.revisar()).toBe(2);
    expect(falso.enviados.map(m => m.text)).toEqual([expect.stringMatching(/venció o ya se usó/), expect.stringMatching(/venció o ya se usó/)]);
    expect(await prisma.contacto.findUnique({ where: { pacienteId } })).toBeNull();

    const bueno = await qr();
    falso.escribe(chat, `/start ${bueno.token}`);
    expect(await bot.revisar()).toBe(1);
    const pedido = falso.ultimo();
    expect(pedido.chat_id).toBe(String(chat));
    expect(pedido.text).toMatch(/voluntario/);
    expect(pedido.text).toMatch(/Nunca envío diagnósticos/);
    expect(pedido.reply_markup.inline_keyboard.flat().map((b: any) => b.callback_data)).toEqual(['consentir:ambos', 'consentir:recordatorio', 'consentir:no']);
    const antes = await comunicacion();
    expect(antes.contacto.estado).toBe('PENDIENTE_ACEPTACION');
    expect(antes.consentimientos.every((c: any) => !c.vigente)).toBe(true);
    await user('post', `/pacientes/${pacienteId}/consentimientos`, 'ENFERMERIA', { proposito: 'RECORDATORIO', otorgado: true }).expect(404); // no existe esa ruta
    falso.escribe(chat, `/start ${bueno.token}`); await bot.revisar(); // el QR ya se usó
    expect(falso.ultimo().text).toMatch(/venció o ya se usó/);

    falso.toca(chat, 'consentir:recordatorio');
    expect(await bot.revisar()).toBe(1);
    expect(falso.botonesCerrados).toHaveLength(1);
    expect(falso.ultimo().text).toMatch(/solo recordatorios/);
    const despues = await comunicacion('OBSTETRA');
    expect(despues.contacto.estado).toBe('VERIFICADO');
    expect(despues.consentimientos).toEqual([expect.objectContaining({ proposito: 'RECORDATORIO', vigente: true, origen: 'PACIENTE_TELEGRAM' }), expect.objectContaining({ proposito: 'RECOMENDACION', vigente: false })]);
    expect((await prisma.consentimiento.findFirst({ where: { pacienteId, proposito: 'RECORDATORIO' } }))!.textoVersion).toMatch(/^telegram-v1/);
  });

  it('el mismo chat no puede quedar ligado a dos pacientes', async () => {
    const e = await qr(otraPaciente);
    falso.escribe(chat, `/start ${e.token}`); await bot.revisar();
    expect(falso.ultimo().text).toMatch(/ya está asociado a otra paciente/);
  });

  it('con consentimiento programa; es idempotente por clave; sin consentimiento de recomendaciones se bloquea', async () => {
    const a = (await interno('mensajes', orden('cita:ok')).expect(200)).body;
    expect(a.estado).toBe('PROGRAMADO');
    expect((await interno('mensajes', orden('cita:ok')).expect(200)).body).toMatchObject({ id: a.id, repetido: true });
    expect((await interno('mensajes', orden('rec:1', 'RECOMENDACION')).expect(200)).body.estado).toBe('BLOQUEADO');
    await interno('mensajes', { ...orden('x'), proposito: 'OTRO' }).expect(400);
  });

  it('el planificador envía de verdad al chat de la paciente al vencer la antelación; cancelar evita el envío', async () => {
    await interno('mensajes', orden('cita:cancelada')).expect(200);
    expect((await interno('mensajes/cancelar', { clave: 'cita:cancelada', motivo: 'Cita anulada' }).expect(200)).body).toEqual({ cancelados: 1 });
    const enviados = await app.get(MensajesService).procesar(new Date(Date.now() + 7200000));
    expect(enviados).toBeGreaterThanOrEqual(1);
    expect(falso.ultimo()).toMatchObject({ chat_id: String(chat), text: expect.stringContaining('tienes una cita') });
    expect(await prisma.mensaje.findUnique({ where: { clave: 'cita:ok' } })).toMatchObject({ estado: 'ENVIADO', intentos: 1, resultado: 'Telegram confirmó el envío' });
    expect((await prisma.mensaje.findUnique({ where: { clave: 'cita:cancelada' } }))!.estado).toBe('CANCELADO');
    expect((await user('get', `/pacientes/${pacienteId}/mensajes`, 'OBSTETRA').expect(200)).body.length).toBeGreaterThanOrEqual(3);
  });

  it('revocar cancela lo pendiente y bloquea nuevos envíos; /ajustes amplía el permiso; /stop lo retira; desvincular cierra', async () => {
    await interno('mensajes', orden('cita:pendiente')).expect(200);
    await user('post', `/pacientes/${pacienteId}/consentimientos/revocar`, 'ENFERMERIA', { proposito: 'RECORDATORIO' }).expect(200);
    await user('post', `/pacientes/${pacienteId}/consentimientos/revocar`, 'ENFERMERIA', { proposito: 'RECORDATORIO' }).expect(404);
    expect((await prisma.mensaje.findUnique({ where: { clave: 'cita:pendiente' } }))!.estado).toBe('CANCELADO');
    expect((await interno('mensajes', orden('cita:nueva')).expect(200)).body.estado).toBe('BLOQUEADO');

    falso.escribe(chat, '/ajustes'); await bot.revisar();
    expect(falso.ultimo().reply_markup).toBeDefined();
    falso.toca(chat, 'consentir:ambos'); await bot.revisar();
    expect((await comunicacion('OBSTETRA')).consentimientos.every((c: any) => c.vigente)).toBe(true);

    await interno('mensajes', orden('cita:pend2')).expect(200);
    falso.escribe(chat, '/stop'); await bot.revisar();
    expect(falso.ultimo().text).toMatch(/ya no recibirás/);
    expect((await prisma.mensaje.findUnique({ where: { clave: 'cita:pend2' } }))!.estado).toBe('CANCELADO');
    const e = await comunicacion('OBSTETRA');
    expect(e.consentimientos.every((c: any) => !c.vigente)).toBe(true);
    expect(e.historial.some((h: any) => h.origen === 'PACIENTE_STOP')).toBe(true);

    await user('post', `/pacientes/${pacienteId}/contacto/desvincular`, 'ENFERMERIA').expect(200);
    expect(await comunicacion('OBSTETRA')).toMatchObject({ contacto: null, desvinculado: true });
  });

  it('«No, gracias» deja a la paciente sin Telegram, y un chat que nunca escaneó un QR solo recibe instrucciones', async () => {
    const e = await qr();
    falso.escribe(chat + 1, `/start ${e.token}`); await bot.revisar();
    falso.toca(chat + 1, 'consentir:no'); await bot.revisar();
    expect(falso.ultimo().text).toMatch(/no te enviaré mensajes/);
    expect(await comunicacion()).toMatchObject({ contacto: null, desvinculado: true });

    falso.escribe(999, '/start'); falso.escribe(999, 'hola'); falso.escribe(999, '/start tokeninventado123');
    await bot.revisar();
    expect(falso.enviados.filter(m => m.chat_id === '999').map(m => m.text)).toEqual([expect.stringMatching(/código QR/), expect.stringMatching(/ajustes/), expect.stringMatching(/venció o ya se usó/)]);
    expect(await prisma.contacto.findUnique({ where: { chatId: '999' } })).toBeNull();
  });

  it('la bitácora de comunicaciones no guarda el texto de los mensajes ni lo que la paciente leyó', async () => {
    const b = JSON.stringify((await user('get', '/auditoria', 'ADMIN_TECNICO')).body);
    expect(b).not.toMatch(/tienes una cita|código es|Acepto recordatorios/i);
    expect(b).toContain('Telegram');
  });
});
