import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configurarApp } from '@maternia/shared/nest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { OutboxService } from '../src/outbox/outbox.service';
import { cedulaFicticia } from './cedulas';
import { cookie } from './sesiones';

const sello = Date.now();
const DOC = cedulaFicticia(sello);
const hoy = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
const enDias = (n: number) => new Date(Date.now() - 5 * 3600000 + n * 86400000).toISOString().slice(0, 10);

describe('Clínico (integración HTTP con PostgreSQL)', () => {
  let app: INestApplication, prisma: PrismaService, pacienteId: string, episodioId: string;
  const api = (m: 'get' | 'post' | 'patch', url: string, rol: 'OBSTETRA' | 'ENFERMERIA' | 'ADMIN_TECNICO', cuerpo?: object) => {
    const r = (request(app.getHttpServer()) as any)[m]('/api/clinico' + url).set('Cookie', cookie(rol));
    return cuerpo ? r.send(cuerpo) : r;
  };
  const paciente = (extra: object = {}) => ({
    consentimientoDatos: true, tipoDocumento: 'CEDULA', documento: DOC, nombres: 'Prueba', apellidos: `Integración${sello}`, fechaNacimiento: '1995-05-05',
    antecedentes: { motivoIngreso: 'EMBARAZO', gestas: 1, partos: 0, cesareas: 0, abortos: 0, fum: enDias(-70), personales: ['HTA'], familiares: [], alergias: 'Ninguna conocida' }, ...extra
  });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configurarApp(app, 'api/clinico'); await app.init();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    const p = await prisma.paciente.findFirst({ where: { documento: DOC } });
    if (p) {
      await prisma.cita.deleteMany({ where: { pacienteId: p.id } });
      await prisma.eventoSeguimiento.deleteMany({ where: { episodio: { pacienteId: p.id } } });
      await prisma.recomendacion.deleteMany({ where: { consulta: { pacienteId: p.id } } });
      await prisma.consulta.deleteMany({ where: { pacienteId: p.id } });
      await prisma.correccion.deleteMany({ where: { entidadId: p.id } });
      await prisma.episodio.deleteMany({ where: { pacienteId: p.id } });
      await prisma.paciente.delete({ where: { id: p.id } });
      await prisma.outbox.deleteMany({ where: { payload: { path: ['pacienteId'], equals: p.id } } });
    }
    await app.close();
  });

  it('exige sesión y deniega por rol: el administrador no entra a datos clínicos (RN-08)', async () => {
    await request(app.getHttpServer()).get('/api/clinico/pacientes').expect(401);
    await request(app.getHttpServer()).get('/api/clinico/health').expect(200);
    await api('get', '/pacientes', 'ADMIN_TECNICO').expect(403);
    await api('get', '/seguimiento', 'ADMIN_TECNICO').expect(403);
    await api('get', '/catalogos', 'ADMIN_TECNICO').expect(403);
    await api('get', '/auditoria', 'ADMIN_TECNICO').expect(200);
    await api('get', '/auditoria', 'OBSTETRA').expect(403);
    await api('get', '/reglas', 'ENFERMERIA').expect(403);
    await api('post', '/pacientes/' + '44444444-4444-4444-8444-444444444444' + '/atenciones', 'ENFERMERIA', {}).expect(403);
  });

  it('registro: sin consentimiento no se guarda nada; con él se genera el número de historia', async () => {
    const sin = await api('post', '/pacientes', 'ENFERMERIA', paciente({ consentimientoDatos: false })).expect(400);
    expect(sin.body.message).toContain('aceptar el tratamiento');
    expect(await prisma.paciente.count({ where: { documento: DOC } })).toBe(0);
    await api('post', '/pacientes', 'ENFERMERIA', paciente({ documento: '1234567890' })).expect(400);
    const mala = await api('post', '/pacientes', 'ENFERMERIA', paciente({ antecedentes: { ...paciente().antecedentes, gestas: 1, partos: 1 } })).expect(400);
    expect(mala.body.message).toMatch(/gestas/);
    await api('post', '/pacientes', 'ENFERMERIA', paciente({ campoIntruso: 'x' })).expect(400);

    const ok = await api('post', '/pacientes', 'ENFERMERIA', paciente()).expect(201);
    expect(ok.body.numeroHistoria).toMatch(/^HC-\d{6}$/);
    pacienteId = ok.body.id;
    const dup = await api('post', '/pacientes', 'ENFERMERIA', paciente()).expect(409);
    expect(dup.body).toMatchObject({ pacienteId });
    const busqueda = await api('get', '/pacientes?q=' + encodeURIComponent(`Integración${sello}`), 'ENFERMERIA').expect(200);
    expect(busqueda.body[0]).toMatchObject({ id: pacienteId, episodioActivo: 'EMBARAZO' });
  });

  it('enfermería ve identificación y antecedentes; la obstetra ve además el historial clínico', async () => {
    const e = await api('get', '/pacientes/' + pacienteId, 'ENFERMERIA').expect(200);
    expect(e.body.antecedentes.personales).toEqual(['HTA']);
    expect(e.body).not.toHaveProperty('ultimaConsulta');
    const o = await api('get', '/pacientes/' + pacienteId, 'OBSTETRA').expect(200);
    expect(o.body.episodios).toHaveLength(1);
    episodioId = o.body.episodioActivo.id;
    expect(o.body.episodioActivo.gestacion.semanas).toBe(10);
    await api('get', '/pacientes/' + pacienteId + '/consultas', 'ENFERMERIA').expect(403);
    await api('get', '/pacientes/no-es-uuid', 'OBSTETRA').expect(400);
  });

  it('RN-09: un solo episodio activo, garantizado por el servicio y por la base de datos', async () => {
    const r = await api('post', `/pacientes/${pacienteId}/episodios`, 'OBSTETRA', { tipo: 'PLANIFICACION', metodo: 'DIU' }).expect(409);
    expect(r.body.message).toMatch(/embarazo activo/);
    await api('post', `/pacientes/${pacienteId}/episodios`, 'ENFERMERIA', { tipo: 'EMBARAZO', fum: enDias(-10) }).expect(403);
    // Aunque se salte el servicio, el índice parcial lo impide.
    await expect(prisma.episodio.create({ data: { pacienteId, tipo: 'PLANIFICACION', metodo: 'DIU', inicio: new Date(), creadoPor: 'x' } })).rejects.toThrow();
  });

  it('consulta subsecuente: calcula el control con la regla vigente, agenda la cita y deja el recordatorio en la cola', async () => {
    const cat = (await api('get', '/catalogos', 'OBSTETRA').expect(200)).body;
    expect(cat.MOTIVO_CONSULTA.length).toBeGreaterThan(0);
    const fecha = hoy();
    const sug = await api('get', `/pacientes/${pacienteId}/proximo-control?episodioId=${episodioId}&fecha=${fecha}`, 'OBSTETRA').expect(200);
    expect(sug.body.regla).not.toBeNull();
    await api('post', `/pacientes/${pacienteId}/atenciones`, 'OBSTETRA', { episodioId, fecha: enDias(1), motivo: 'CONTROL_PRENATAL', notas: 'x futura' }).expect(400);

    const cita = new Date(Date.now() + 25 * 86400000).toISOString();
    const r = await api('post', `/pacientes/${pacienteId}/atenciones`, 'OBSTETRA', {
      episodioId, fecha, motivo: 'CONTROL_PRENATAL', notas: 'Evolución favorable (dato ficticio).',
      recomendaciones: [{ texto: 'Hidratación abundante', autorizar: true }, { texto: 'Solo nota interna', autorizar: false }], proximoControl: { fechaHora: cita }
    }).expect(201);
    expect(r.body).toMatchObject({ recomendaciones: 2, advertencias: [] });

    const seg = (await api('get', `/pacientes/${pacienteId}/seguimiento`, 'OBSTETRA').expect(200)).body;
    // La fecha la define la regla vigente (que la obstetra puede cambiar), no un valor fijo.
    expect(seg.eventos[0]).toMatchObject({ estado: 'CONFIRMADO', fechaClinica: sug.body.fechaClinica });
    expect(seg.citas[0].estado).toBe('CONFIRMADA');
    const cola = await prisma.outbox.findMany({ where: { estado: 'PENDIENTE', payload: { path: ['pacienteId'], equals: pacienteId } } });
    expect(cola.map(o => (o.payload as any).proposito).sort()).toEqual(['RECOMENDACION', 'RECORDATORIO']);
    const recordatorio = cola.find(o => (o.payload as any).proposito === 'RECORDATORIO')!.payload as any;
    expect(recordatorio.texto).not.toMatch(/embarazo|prenatal|Evolución/i);

    const consultas = (await api('get', `/pacientes/${pacienteId}/consultas`, 'OBSTETRA').expect(200)).body;
    expect(consultas).toHaveLength(1);
    expect(consultas[0].recomendaciones).toHaveLength(2);
    const bandeja = (await api('get', '/seguimiento', 'OBSTETRA').expect(200)).body;
    expect(bandeja.some((b: any) => b.paciente.id === pacienteId && b.semaforo === 'VERDE')).toBe(true);

    // La cola se entrega al servicio de Comunicaciones con reintentos; sin él, las órdenes se conservan.
    process.env.COMUNICACIONES_URL = 'http://127.0.0.1:9/api/comunicaciones';
    expect(await app.get(OutboxService).procesar()).toBe(0);
    expect(await prisma.outbox.count({ where: { estado: 'PENDIENTE', intentos: { gte: 1 }, payload: { path: ['pacienteId'], equals: pacienteId } } })).toBeGreaterThan(0);
  });

  it('una consulta no se sobrescribe: la corrección guarda el valor anterior (RNF-02)', async () => {
    const [c] = (await api('get', `/pacientes/${pacienteId}/consultas`, 'OBSTETRA')).body;
    await api('patch', '/consultas/' + c.id, 'OBSTETRA', { motivoCorreccion: 'x', notas: 'nuevo texto' }).expect(400);
    await api('patch', '/consultas/' + c.id, 'OBSTETRA', { motivoCorreccion: 'Error de transcripción', notas: 'Texto corregido (dato ficticio).' }).expect(200);
    const hist = (await api('get', `/pacientes/${pacienteId}/historial`, 'OBSTETRA').expect(200)).body;
    expect(hist[0]).toMatchObject({ entidad: 'Consulta', campo: 'notas', anterior: 'Evolución favorable (dato ficticio).', nuevo: 'Texto corregido (dato ficticio).', motivo: 'Error de transcripción' });
    const enf = (await api('get', `/pacientes/${pacienteId}/historial`, 'ENFERMERIA').expect(200)).body;
    expect(enf.every((h: any) => h.entidad === 'Paciente')).toBe(true);
  });

  it('enfermería corrige un dato inicial con motivo y queda trazado', async () => {
    await api('patch', '/pacientes/' + pacienteId, 'ENFERMERIA', { motivo: 'Error de digitación', cambios: { apellidos: `Integración${sello}-B` } }).expect(200);
    const hist = (await api('get', `/pacientes/${pacienteId}/historial`, 'ENFERMERIA')).body;
    expect(hist[0]).toMatchObject({ campo: 'apellidos', anterior: `Integración${sello}`, autor: 'Prueba ENFERMERIA' });
  });

  it('cerrar el embarazo anula el seguimiento y cancela los recordatorios; luego se puede abrir planificación', async () => {
    await api('post', `/episodios/${episodioId}/cerrar`, 'OBSTETRA', { motivo: 'NO_EXISTE' }).expect(400);
    await api('post', `/episodios/${episodioId}/cerrar`, 'OBSTETRA', { motivo: 'PARTO' }).expect(200);
    const seg = (await api('get', `/pacientes/${pacienteId}/seguimiento`, 'OBSTETRA')).body;
    expect(seg.eventos[0].estado).toBe('ANULADO');
    expect(seg.citas[0].estado).toBe('ANULADA');
    expect(await prisma.outbox.count({ where: { operacion: 'CANCELAR', payload: { path: ['motivo'], equals: 'Episodio cerrado' } } })).toBeGreaterThan(0);
    await api('post', `/pacientes/${pacienteId}/atenciones`, 'OBSTETRA', { episodioId, fecha: hoy(), motivo: 'CONTROL_PRENATAL', notas: 'tras cierre' }).expect(409);
    await api('post', `/pacientes/${pacienteId}/episodios`, 'OBSTETRA', { tipo: 'PLANIFICACION', metodo: 'DIU' }).expect(201);
  });

  it('reglas: versión automática y casos de referencia obligatorios para activarla', async () => {
    const mala = await api('post', '/reglas', 'OBSTETRA', { tipo: 'EMBARAZO', intervaloDias: 30, avisoDias: 5, antelacionDias: 1, vigenteDesde: '2099-01-01', confirmar: true, casos: [{ fechaReferencia: '2099-01-01', fechaClinicaEsperada: '2099-01-02' }] }).expect(422);
    expect(mala.body.resultados[0].coincide).toBe(false);
    await api('post', '/reglas', 'OBSTETRA', { tipo: 'EMBARAZO', intervaloDias: 30, avisoDias: 5, antelacionDias: 1, vigenteDesde: '2099-01-01' }).expect(400);
    const lista = (await api('get', '/reglas', 'OBSTETRA').expect(200)).body;
    expect(lista.find((r: any) => r.esDemostracion)).toBeDefined();
  });

  it('la bitácora clínica no contiene datos personales ni clínicos', async () => {
    const b = (await api('get', '/auditoria', 'ADMIN_TECNICO').expect(200)).body;
    const texto = JSON.stringify(b);
    expect(b.length).toBeGreaterThan(3);
    expect(texto).not.toContain(DOC);
    expect(texto).not.toMatch(/Evolución favorable|Hidratación|Integración/);
  });
});
