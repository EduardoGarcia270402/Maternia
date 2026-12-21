import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '@maternia/shared/nest';
import { AppModule } from '../src/app.module';
import { MailService } from '../src/auth/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { cedulaFicticia } from './cedulas';

const PASS = process.env.SEED_PASSWORD!;
const sello = Date.now();
const correoNuevo = `prueba.${sello}@maternia.test`;
const NUEVA = 'Clave-Nueva-2026x';

const cookiesDe = (r: { headers: unknown }) => (r.headers as Record<string, string[]>)['set-cookie'];

describe('Identidad (integración HTTP con PostgreSQL)', () => {
  let app: INestApplication, prisma: PrismaService;
  const correos: { para: string; codigo: string }[] = [];
  const server = () => app.getHttpServer();
  const sesion = async (correo: string, contrasena = PASS) => {
    const agente = request.agent(server());
    const r = await agente.post('/api/identidad/auth/login').send({ correo, contrasena });
    return { agente, r };
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService).useValue({ enviarCodigoActivacion: async (para: string, _n: string, codigo: string) => { correos.push({ para, codigo }); } })
      .compile();
    app = mod.createNestApplication(); configurarApp(app, 'api/identidad'); await app.init();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await prisma.usuario.deleteMany({ where: { correo: { startsWith: 'prueba.' } } });
    await prisma.auditoriaAcceso.deleteMany({ where: { resumen: { contains: 'prueba.' } } });
    await app.close();
  });

  it('health y JWKS son públicos; el resto exige sesión', async () => {
    await request(server()).get('/api/identidad/health').expect(200);
    const jwks = await request(server()).get('/api/identidad/.well-known/jwks.json').expect(200);
    expect(jwks.body.keys[0]).toMatchObject({ alg: 'RS256' });
    await request(server()).get('/api/identidad/cuentas').expect(401);
    await request(server()).get('/api/identidad/auth/me').expect(401);
  });

  it('rechaza credenciales inválidas con mensaje genérico', async () => {
    const r = await request(server()).post('/api/identidad/auth/login').send({ correo: 'nadie@maternia.test', contrasena: 'x' }).expect(401);
    expect(r.body.message).toBe('Correo o contraseña incorrectos');
    await request(server()).post('/api/identidad/auth/login').send({ correo: 1 }).expect(400);
  });

  it('flujo completo: solicitud → aprobación de la obstetra → código al correo → activación → sesión', async () => {
    const admin = await sesion('admin@maternia.test');
    expect(admin.r.status).toBe(200);
    expect(cookiesDe(admin.r).join(';')).toMatch(/HttpOnly/i);

    // El administrador no puede crear administradores ni usar otro dominio.
    await admin.agente.post('/api/identidad/cuentas/solicitudes').send({ correo: correoNuevo, cedula: cedulaFicticia(sello), nombres: 'Prueba', apellidos: 'Flujo', rol: 'ADMIN_TECNICO' }).expect(400);
    const dominio = await admin.agente.post('/api/identidad/cuentas/solicitudes').send({ correo: `prueba.${sello}@gmail.com`, cedula: cedulaFicticia(sello), nombres: 'Prueba', apellidos: 'Flujo', rol: 'ENFERMERIA' }).expect(400);
    expect(dominio.body.message).toContain('@maternia.test');

    await admin.agente.post('/api/identidad/cuentas/solicitudes').send({ correo: correoNuevo, cedula: cedulaFicticia(sello), nombres: 'Prueba', apellidos: 'Flujo', rol: 'ENFERMERIA' }).expect(201);
    expect(correos).toHaveLength(0); // sin aprobación no se envía ningún código

    // El administrador no aprueba; la cuenta aún no inicia sesión.
    const lista = await admin.agente.get('/api/identidad/cuentas').expect(200);
    const nueva = lista.body.find((c: any) => c.correo === correoNuevo);
    expect(nueva).toMatchObject({ estado: 'PENDIENTE_APROBACION', solicitudPendiente: { tipo: 'ALTA' } });
    expect(nueva).not.toHaveProperty('passwordHash');
    await admin.agente.get('/api/identidad/solicitudes').expect(403);
    expect((await sesion(correoNuevo, NUEVA)).r.status).toBe(401);

    const obs = await sesion('obstetra@maternia.test');
    const pendientes = await obs.agente.get('/api/identidad/solicitudes').expect(200);
    const solicitud = pendientes.body.find((s: any) => s.usuario.correo === correoNuevo);
    await obs.agente.get('/api/identidad/cuentas').expect(403);
    await obs.agente.post(`/api/identidad/solicitudes/${solicitud.id}/resolver`).send({ aprobar: true }).expect(200);
    expect(correos).toHaveLength(1);
    expect(correos[0].para).toBe(correoNuevo);
    await obs.agente.post(`/api/identidad/solicitudes/${solicitud.id}/resolver`).send({ aprobar: true }).expect(409);

    // Antes de activar no entra; con código malo no activa; con el correcto sí.
    expect((await sesion(correoNuevo, NUEVA)).r.status).toBe(401);
    await request(server()).post('/api/identidad/auth/activar').send({ correo: correoNuevo, codigo: '000000', contrasena: NUEVA }).expect(400);
    await request(server()).post('/api/identidad/auth/activar').send({ correo: correoNuevo, codigo: correos[0].codigo, contrasena: 'corta' }).expect(400);
    await request(server()).post('/api/identidad/auth/activar').send({ correo: correoNuevo, codigo: correos[0].codigo, contrasena: NUEVA }).expect(200);
    await request(server()).post('/api/identidad/auth/activar').send({ correo: correoNuevo, codigo: correos[0].codigo, contrasena: NUEVA }).expect(400);

    const nuevaSesion = await sesion(correoNuevo, NUEVA);
    expect(nuevaSesion.r.status).toBe(200);
    expect(nuevaSesion.r.body).toMatchObject({ rol: 'ENFERMERIA', nombre: 'Prueba Flujo' });
    expect((await nuevaSesion.agente.get('/api/identidad/auth/me').expect(200)).body.correo).toBe(correoNuevo);
    await nuevaSesion.agente.get('/api/identidad/cuentas').expect(403); // permisos mínimos
    await nuevaSesion.agente.get('/api/identidad/auditoria').expect(403);

    // Bitácora del administrador: sin datos sensibles.
    const bitacora = await admin.agente.get('/api/identidad/auditoria').expect(200);
    // Comprueba valores, no palabras: la bitácora puede tener historial de otras pruebas.
    const texto = JSON.stringify(bitacora.body);
    expect(texto).not.toMatch(/passwordHash/i);
    expect(texto).not.toContain(correos[0].codigo);
    expect(texto).not.toContain(NUEVA);
    expect(bitacora.body.some((b: any) => b.accion === 'ACTIVACION')).toBe(true);
  });

  it('rota el token de refresco y detecta su reutilización', async () => {
    const { agente, r } = await sesion('enfermeria@maternia.test');
    const viejo = cookiesDe(r).find(c => c.startsWith('maternia_rt='))!.split(';')[0];
    const nuevo = await agente.post('/api/identidad/auth/refresh').expect(200);
    expect(cookiesDe(nuevo).join(';')).toContain('maternia_rt=');
    const reuso = await request(server()).post('/api/identidad/auth/refresh').set('Cookie', viejo).expect(401);
    expect(reuso.body.message).toBeDefined();
    await agente.post('/api/identidad/auth/refresh').expect(401); // la reutilización cerró todas las sesiones
  });

  it('cerrar sesión revoca el refresco', async () => {
    const { agente } = await sesion('obstetra@maternia.test');
    await agente.post('/api/identidad/auth/logout').expect(200);
    await agente.post('/api/identidad/auth/refresh').expect(401);
  });

  it('bloquea la cuenta tras cinco intentos y el administrador la libera', async () => {
    const correo = `prueba.${sello}@maternia.test`;
    for (let i = 0; i < 5; i++) await request(server()).post('/api/identidad/auth/login').send({ correo, contrasena: 'incorrecta-' + i }).expect(401);
    const r = await request(server()).post('/api/identidad/auth/login').send({ correo, contrasena: NUEVA }).expect(403);
    expect(r.body.message).toMatch(/bloqueada/);
    const admin = await sesion('admin@maternia.test');
    const id = (await admin.agente.get('/api/identidad/cuentas')).body.find((c: any) => c.correo === correo).id;
    await admin.agente.post(`/api/identidad/cuentas/${id}/desbloquear`).expect(200);
    expect((await sesion(correo, NUEVA)).r.status).toBe(200);
    await admin.agente.post('/api/identidad/cuentas/no-es-uuid/desbloquear').expect(400);
  });

  it('cambio de rol queda pendiente hasta que la obstetra lo apruebe; suspender cierra la sesión', async () => {
    const admin = await sesion('admin@maternia.test');
    const id = (await admin.agente.get('/api/identidad/cuentas')).body.find((c: any) => c.correo === correoNuevo).id;
    await admin.agente.post(`/api/identidad/cuentas/${id}/rol`).send({ rol: 'ADMIN_TECNICO' }).expect(400);
    await admin.agente.post(`/api/identidad/cuentas/${id}/rol`).send({ rol: 'OBSTETRA' }).expect(200);
    expect((await prisma.usuario.findUnique({ where: { id } }))!.rol).toBe('ENFERMERIA');
    const obs = await sesion('obstetra@maternia.test');
    const s = (await obs.agente.get('/api/identidad/solicitudes')).body.find((x: any) => x.tipo === 'CAMBIO_ROL' && x.usuario.id === id);
    await obs.agente.post(`/api/identidad/solicitudes/${s.id}/resolver`).send({ aprobar: true }).expect(200);
    expect((await prisma.usuario.findUnique({ where: { id } }))!.rol).toBe('OBSTETRA');

    const enSesion = await sesion(correoNuevo, NUEVA);
    await admin.agente.post(`/api/identidad/cuentas/${id}/suspender`).expect(200);
    await enSesion.agente.post('/api/identidad/auth/refresh').expect(401);
    expect((await sesion(correoNuevo, NUEVA)).r.status).toBe(403);
    await admin.agente.post('/api/identidad/cuentas/' + (await prisma.usuario.findFirst({ where: { correo: 'admin@maternia.test' } }))!.id + '/suspender').expect(400);
  });
});
