import { ConflictException, NotFoundException } from '@nestjs/common';
import { MensajesService } from './mensajes.service';
import { crearPrismaMock, obstetra } from '../testing/prisma-mock';

describe('MensajesService (RNF-03: nada sale sin contacto verificado, consentimiento y autorización)', () => {
  let prisma: any, auditoria: any, telegram: any, svc: MensajesService;
  const orden = (extra = {}) => ({ clave: 'cita:1', pacienteId: 'p1', proposito: 'RECORDATORIO' as const, texto: 'Recordatorio de MATERNIA: tienes una cita.', programarPara: new Date(Date.now() + 86400000).toISOString(), ...extra });
  const habilitar = () => { prisma.contacto.findUnique.mockResolvedValue({ estado: 'VERIFICADO', chatId: '555' }); prisma.consentimiento.findFirst.mockResolvedValue({ id: 'c' }); };
  beforeEach(() => {
    prisma = crearPrismaMock();
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    telegram = { enviar: jest.fn().mockResolvedValue('ENVIADO') };
    prisma.mensaje.create.mockImplementation(async ({ data }: any) => ({ id: 'm1', ...data }));
    svc = new MensajesService(prisma, auditoria, telegram);
  });

  describe('programar', () => {
    it('S01 con contacto verificado y consentimiento queda programado', async () => {
      habilitar();
      expect(await svc.programar(orden())).toMatchObject({ estado: 'PROGRAMADO', repetido: false });
    });
    it.each([
      ['sin contacto', () => undefined, 'contacto de Telegram verificado'],
      ['contacto sin verificar', () => prisma.contacto.findUnique.mockResolvedValue({ estado: 'PENDIENTE_ACEPTACION', chatId: '5' }), 'verificado'],
      ['sin consentimiento', () => { prisma.contacto.findUnique.mockResolvedValue({ estado: 'VERIFICADO', chatId: '5' }); prisma.consentimiento.findFirst.mockResolvedValue(null); }, 'consentimiento vigente']
    ])('S02 se bloquea %s y se registra el motivo', async (_n, preparar, motivo) => {
      preparar();
      const r = await svc.programar(orden());
      expect(r.estado).toBe('BLOQUEADO');
      expect(prisma.mensaje.create.mock.calls[0][0].data.resultado).toContain(motivo);
      expect(auditoria.registrar).toHaveBeenCalledWith(null, 'ENVIO_BLOQUEADO', expect.any(String));
    });
    it('S03 es idempotente: la misma clave no crea otro mensaje (RN-04)', async () => {
      prisma.mensaje.findUnique.mockResolvedValue({ id: 'm0', estado: 'PROGRAMADO' });
      expect(await svc.programar(orden())).toEqual({ id: 'm0', estado: 'PROGRAMADO', repetido: true });
      expect(prisma.mensaje.create).not.toHaveBeenCalled();
    });
    it.each([['propósito', { proposito: 'OTRO' }], ['fecha', { programarPara: 'x' }], ['texto vacío', { texto: ' ' }], ['texto largo', { texto: 'x'.repeat(1001) }], ['clave', { clave: '' }]])('S04 rechaza una orden con %s inválido', async (_n, extra) => {
      await expect(svc.programar(orden(extra as any))).rejects.toThrow();
    });
  });

  it('S05 cancelar solo afecta lo programado y es idempotente', async () => {
    prisma.mensaje.updateMany.mockResolvedValue({ count: 0 });
    expect(await svc.cancelar({ clave: 'cita:1', motivo: 'Cita anulada' })).toEqual({ cancelados: 0 });
    expect(prisma.mensaje.updateMany.mock.calls[0][0].where).toEqual({ clave: 'cita:1', estado: 'PROGRAMADO' });
  });

  describe('planificador', () => {
    const vencido = (extra = {}) => ({ id: 'm1', pacienteId: 'p1', proposito: 'RECORDATORIO', texto: 'Hola', intentos: 0, ...extra });
    it('S06 envía lo vencido y registra que Telegram lo confirmó', async () => {
      habilitar(); prisma.mensaje.findMany.mockResolvedValue([vencido()]);
      expect(await svc.procesar()).toBe(1);
      expect(telegram.enviar).toHaveBeenCalledWith('555', 'Hola');
      expect(prisma.mensaje.update.mock.calls[0][0].data).toMatchObject({ estado: 'ENVIADO', resultado: 'Telegram confirmó el envío' });
    });
    it('S07 vuelve a comprobar el consentimiento al enviar: si se revocó, bloquea y no envía', async () => {
      prisma.mensaje.findMany.mockResolvedValue([vencido()]);
      prisma.contacto.findUnique.mockResolvedValue({ estado: 'VERIFICADO', chatId: '555' }); prisma.consentimiento.findFirst.mockResolvedValue(null);
      expect(await svc.procesar()).toBe(0);
      expect(telegram.enviar).not.toHaveBeenCalled();
      expect(prisma.mensaje.update.mock.calls[0][0].data.estado).toBe('BLOQUEADO');
    });
    it('S08 si Telegram falla reintenta con espera y al tercer intento lo marca fallido', async () => {
      habilitar(); telegram.enviar.mockRejectedValue(new Error('x'));
      prisma.mensaje.findMany.mockResolvedValue([vencido({ intentos: 0 })]);
      await svc.procesar(new Date('2027-01-01T00:00:00Z'));
      expect(prisma.mensaje.update.mock.calls[0][0].data).toMatchObject({ estado: 'PROGRAMADO', intentos: 1 });
      expect(prisma.mensaje.update.mock.calls[0][0].data.proximoIntento.toISOString()).toBe('2027-01-01T00:02:00.000Z');
      prisma.mensaje.findMany.mockResolvedValue([vencido({ intentos: 2 })]);
      await svc.procesar();
      expect(prisma.mensaje.update.mock.calls[1][0].data.estado).toBe('FALLIDO');
      expect(auditoria.registrar).toHaveBeenCalledWith(null, 'ENVIO_FALLIDO', expect.any(String));
    });
    it('S09b si la base de datos falla, el planificador sigue vivo', async () => {
      prisma.mensaje.findMany.mockRejectedValue(new Error('Can\'t reach database server'));
      await expect(svc.procesar()).resolves.toBe(0);
    });
    it('S09 no se solapan dos ejecuciones', async () => {
      let liberar!: () => void;
      prisma.mensaje.findMany.mockReturnValue(new Promise(r => { liberar = () => r([]); }));
      const primera = svc.procesar();
      expect(await svc.procesar()).toBe(0);
      liberar(); await primera;
    });
  });

  describe('consultas y reintento', () => {
    it('S10 lista los mensajes de una paciente y lo que requiere atención', async () => {
      prisma.mensaje.findMany.mockResolvedValue([{ id: 'm', proposito: 'RECORDATORIO', texto: 't', estado: 'FALLIDO', programadoPara: new Date(), resultado: 'x', pacienteId: 'p1' }]);
      expect((await svc.deLaPaciente('p1'))[0].estado).toBe('FALLIDO');
      expect((await svc.requierenAtencion())[0].pacienteId).toBe('p1');
      expect(prisma.mensaje.findMany.mock.calls[1][0].where.estado).toEqual({ in: ['FALLIDO', 'BLOQUEADO'] });
    });
    it('S11 reintentar solo aplica a fallidos o bloqueados', async () => {
      prisma.mensaje.findUnique.mockResolvedValue({ id: 'm', estado: 'FALLIDO', proposito: 'RECORDATORIO', programadoPara: new Date(Date.now() - 1000) });
      await svc.reintentar('m', obstetra);
      expect(prisma.mensaje.update.mock.calls[0][0].data).toMatchObject({ estado: 'PROGRAMADO', intentos: 0 });
      prisma.mensaje.findUnique.mockResolvedValue({ id: 'm', estado: 'ENVIADO' });
      await expect(svc.reintentar('m', obstetra)).rejects.toThrow(ConflictException);
      prisma.mensaje.findUnique.mockResolvedValue(null);
      await expect(svc.reintentar('m', obstetra)).rejects.toThrow(NotFoundException);
    });
  });
});
