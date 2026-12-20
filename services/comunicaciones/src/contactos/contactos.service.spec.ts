import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ContactosService } from './contactos.service';
import { crearPrismaMock, enfermera } from '../testing/prisma-mock';
import { TEXTO_VERSION } from '../telegram/textos';

describe('ContactosService (vinculación y consentimiento)', () => {
  let prisma: any, auditoria: any, telegram: any, svc: ContactosService;
  beforeEach(() => {
    prisma = crearPrismaMock();
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    telegram = { estado: jest.fn().mockResolvedValue({ usuario: 'MaterniaBot' }) };
    prisma.enlaceVinculacion.create.mockImplementation(async ({ data }: any) => data);
    svc = new ContactosService(prisma, auditoria, telegram);
  });
  const enlaceValido = (extra = {}) => ({ id: 'en1', pacienteId: 'p1', usadoAt: null, expiraAt: new Date(Date.now() + 60000), ...extra });

  describe('enlace de vinculación', () => {
    it('C01 genera un token de un solo uso que vence y guarda solo su resumen', async () => {
      const r = await svc.crearEnlace('p1', enfermera);
      expect(r.token.length).toBeGreaterThanOrEqual(20);
      expect(prisma.enlaceVinculacion.create.mock.calls[0][0].data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify(prisma.enlaceVinculacion.create.mock.calls[0][0])).not.toContain(r.token);
      expect(r.url).toBe(`https://t.me/MaterniaBot?start=${r.token}`);
      expect(r.expiraAt.getTime()).toBeGreaterThan(Date.now());
    });
    it('C01b un QR nuevo invalida el anterior y cancelar deja el QR sin efecto', async () => {
      await svc.crearEnlace('p1', enfermera);
      expect(prisma.enlaceVinculacion.updateMany).toHaveBeenCalledWith({ where: { pacienteId: 'p1', usadoAt: null }, data: { usadoAt: expect.any(Date) } });
      prisma.enlaceVinculacion.updateMany.mockClear().mockResolvedValue({ count: 1 });
      await svc.cancelarEnlace('tok', enfermera);
      expect(prisma.enlaceVinculacion.updateMany.mock.calls[0][0].where.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(auditoria.registrar).toHaveBeenCalledWith(enfermera, 'CANCELAR_ENLACE', expect.any(String));
      auditoria.registrar.mockClear(); prisma.enlaceVinculacion.updateMany.mockResolvedValue({ count: 0 });
      await svc.cancelarEnlace('tok', enfermera);
      expect(auditoria.registrar).not.toHaveBeenCalled();
    });
    it('C02 el enlace es el del bot y se exige que esté conectado', async () => {
      expect((await svc.crearEnlace('p1', enfermera)).url).toMatch(/^https:\/\/t\.me\/MaterniaBot\?start=/);
      telegram.estado.mockResolvedValue({ usuario: undefined });
      await expect(svc.crearEnlace('p1', enfermera)).rejects.toThrow('bot de Telegram no está conectado');
    });
  });

  describe('vincular', () => {
    it('C03 asocia el chat, espera la decisión de la paciente y consume el enlace', async () => {
      prisma.enlaceVinculacion.findUnique.mockResolvedValue(enlaceValido());
      expect(await svc.vincular('tok', '555')).toEqual({ pacienteId: 'p1' });
      expect(prisma.contacto.upsert.mock.calls[0][0].update).toMatchObject({ chatId: '555', estado: 'PENDIENTE_ACEPTACION' });
      expect(prisma.enlaceVinculacion.update).toHaveBeenCalledWith({ where: { id: 'en1' }, data: { usadoAt: expect.any(Date) } });
    });
    it.each([['inexistente', null], ['usado', enlaceValido({ usadoAt: new Date() })], ['vencido', enlaceValido({ expiraAt: new Date(Date.now() - 1) })]])('C04 rechaza un enlace %s', async (_n, enlace) => {
      prisma.enlaceVinculacion.findUnique.mockResolvedValue(enlace);
      await expect(svc.vincular('tok', '555')).rejects.toThrow('venció o ya se usó');
    });
    it('C05 un chat ya ligado a otra paciente no se reutiliza (RSK-07)', async () => {
      prisma.enlaceVinculacion.findUnique.mockResolvedValue(enlaceValido());
      prisma.contacto.findUnique.mockResolvedValue({ pacienteId: 'otra', estado: 'VERIFICADO' });
      await expect(svc.vincular('tok', '555')).rejects.toThrow(ConflictException);
      expect(prisma.contacto.upsert).not.toHaveBeenCalled();
    });
  });

  describe('la paciente elige en Telegram', () => {
    const contacto = (estado = 'PENDIENTE_ACEPTACION') => ({ pacienteId: 'p1', chatId: '555', estado });
    it('C07 aceptar ambos propósitos verifica el contacto y guarda el texto que leyó', async () => {
      prisma.contacto.findUnique.mockResolvedValue(contacto());
      expect(await svc.responderConsentimiento('555', 'ambos')).toEqual({ propositos: ['RECORDATORIO', 'RECOMENDACION'] });
      expect(prisma.contacto.update.mock.calls[0][0].data).toMatchObject({ estado: 'VERIFICADO', verificadoPor: expect.stringContaining('paciente') });
      expect(prisma.consentimiento.create).toHaveBeenCalledTimes(2);
      expect(prisma.consentimiento.create.mock.calls[0][0].data).toMatchObject({ origen: 'PACIENTE_TELEGRAM', textoVersion: TEXTO_VERSION });
    });
    it('C08 aceptar solo recordatorios no da permiso para recomendaciones', async () => {
      prisma.contacto.findUnique.mockResolvedValue(contacto());
      await svc.responderConsentimiento('555', 'recordatorio');
      expect(prisma.consentimiento.create).toHaveBeenCalledTimes(1);
      expect(prisma.consentimiento.create.mock.calls[0][0].data.proposito).toBe('RECORDATORIO');
    });
    it('C09 decir «No, gracias» antes de aceptar deja la paciente sin Telegram y sin consentimientos', async () => {
      prisma.contacto.findUnique.mockResolvedValue(contacto());
      expect(await svc.responderConsentimiento('555', 'no')).toEqual({ propositos: [] });
      expect(prisma.contacto.update.mock.calls[0][0].data).toEqual({ estado: 'REVOCADO', chatId: null });
      expect(prisma.consentimiento.create).not.toHaveBeenCalled();
    });
    it('C10 cambiar de idea con /ajustes retira lo que ya no acepta y cancela esos mensajes', async () => {
      prisma.contacto.findUnique.mockResolvedValue(contacto('VERIFICADO'));
      prisma.consentimiento.findFirst.mockImplementation(async ({ where }: any) => (where.proposito === 'RECOMENDACION' ? { id: 'c2' } : { id: 'c1' }));
      await svc.responderConsentimiento('555', 'recordatorio');
      expect(prisma.consentimiento.update).toHaveBeenCalledWith({ where: { id: 'c2' }, data: { revocadoAt: expect.any(Date) } });
      expect(prisma.consentimiento.create).not.toHaveBeenCalled();
      expect(prisma.mensaje.updateMany.mock.calls[0][0]).toMatchObject({ where: { proposito: 'RECOMENDACION', estado: 'PROGRAMADO' }, data: { estado: 'CANCELADO' } });
    });
    it('C11 un chat desconocido o desvinculado no puede registrar consentimientos', async () => {
      await expect(svc.responderConsentimiento('999', 'ambos')).rejects.toThrow(BadRequestException);
      prisma.contacto.findUnique.mockResolvedValue(contacto('REVOCADO'));
      await expect(svc.responderConsentimiento('555', 'ambos')).rejects.toThrow('no está vinculado');
      expect(prisma.consentimiento.create).not.toHaveBeenCalled();
    });
    it('C11b chatVinculado distingue un chat ligado de uno desvinculado', async () => {
      prisma.contacto.findUnique.mockResolvedValue(contacto());
      expect(await svc.chatVinculado('555')).toBe(true);
      prisma.contacto.findUnique.mockResolvedValue(contacto('REVOCADO'));
      expect(await svc.chatVinculado('555')).toBe(false);
    });
  });

  describe('retirar consentimiento, desvincular y /stop', () => {
    it('C13 quien atiende solo puede revocar, y se cancelan los mensajes programados de ese propósito', async () => {
      prisma.consentimiento.updateMany.mockResolvedValue({ count: 1 });
      await svc.revocarConsentimiento('p1', 'RECORDATORIO', enfermera);
      expect(prisma.mensaje.updateMany.mock.calls[0][0]).toMatchObject({ where: { pacienteId: 'p1', estado: 'PROGRAMADO', proposito: 'RECORDATORIO' }, data: { estado: 'CANCELADO' } });
      prisma.consentimiento.updateMany.mockResolvedValue({ count: 0 });
      await expect(svc.revocarConsentimiento('p1', 'RECORDATORIO', enfermera)).rejects.toThrow(NotFoundException);
    });
    it('C14 desvincular borra el chat, revoca todo y cancela los envíos pendientes', async () => {
      prisma.contacto.findUnique.mockResolvedValue({ estado: 'VERIFICADO' });
      await svc.desvincular('p1', enfermera);
      expect(prisma.contacto.update.mock.calls[0][0].data).toMatchObject({ estado: 'REVOCADO', chatId: null });
      expect(prisma.mensaje.updateMany).toHaveBeenCalled();
      prisma.contacto.findUnique.mockResolvedValue(null);
      await expect(svc.desvincular('p1', enfermera)).rejects.toThrow(NotFoundException);
    });
    it('C15 /stop revoca los consentimientos con origen de la paciente', async () => {
      prisma.contacto.findUnique.mockResolvedValue({ pacienteId: 'p1', estado: 'VERIFICADO' });
      expect(await svc.revocarPorChat('555')).toBe(true);
      expect(prisma.consentimiento.updateMany.mock.calls[0][0].data).toMatchObject({ origen: 'PACIENTE_STOP' });
      prisma.contacto.findUnique.mockResolvedValue(null);
      expect(await svc.revocarPorChat('999')).toBe(false);
    });
    it('C15b /stop antes de aceptar deja el contacto desvinculado', async () => {
      prisma.contacto.findUnique.mockResolvedValue({ pacienteId: 'p1', estado: 'PENDIENTE_ACEPTACION' });
      await svc.revocarPorChat('555');
      expect(prisma.contacto.update.mock.calls[0][0].data).toEqual({ estado: 'REVOCADO', chatId: null });
    });
  });

  it('C16 el estado resume contacto y consentimientos vigentes', async () => {
    prisma.contacto.findUnique.mockResolvedValue({ estado: 'VERIFICADO', verificadoAt: new Date(), verificadoPor: 'La paciente' });
    prisma.consentimiento.findMany.mockResolvedValue([{ proposito: 'RECORDATORIO', otorgadoAt: new Date(), revocadoAt: null, origen: 'PACIENTE_TELEGRAM' }, { proposito: 'RECOMENDACION', otorgadoAt: new Date(), revocadoAt: new Date(), origen: 'PACIENTE_STOP' }]);
    const e = await svc.estado('p1');
    expect(e.consentimientos).toEqual([expect.objectContaining({ proposito: 'RECORDATORIO', vigente: true }), expect.objectContaining({ proposito: 'RECOMENDACION', vigente: false })]);
    expect(e.historial).toHaveLength(1);
    prisma.contacto.findUnique.mockResolvedValue({ estado: 'REVOCADO' });
    const r = await svc.estado('p1');
    expect(r.contacto).toBeNull();
    expect(r.desvinculado).toBe(true);
  });
});
