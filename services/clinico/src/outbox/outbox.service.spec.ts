import { OutboxService } from './outbox.service';
import { crearPrismaMock } from '../testing/prisma-mock';
import * as nest from '@maternia/shared/nest';

jest.mock('@maternia/shared/nest', () => ({ ...jest.requireActual('@maternia/shared/nest'), llamarInterno: jest.fn() }));

describe('OutboxService', () => {
  let prisma: any, svc: OutboxService;
  const llamar = nest.llamarInterno as jest.Mock;
  const fila = (extra = {}) => ({ id: 'o1', operacion: 'PROGRAMAR', clave: 'cita:1', payload: { clave: 'cita:1' }, intentos: 0, ...extra });
  beforeEach(() => { prisma = crearPrismaMock(); svc = new OutboxService(prisma); llamar.mockReset(); });

  it('programar y cancelar guardan la orden con su clave', async () => {
    await svc.programar({ clave: 'cita:1', pacienteId: 'p', proposito: 'RECORDATORIO', texto: 't', programarPara: 'x' });
    await svc.cancelar({ clave: 'cita:1', motivo: 'm' });
    expect(prisma.outbox.create.mock.calls.map((c: any) => c[0].data.operacion)).toEqual(['PROGRAMAR', 'CANCELAR']);
  });
  it('entrega las órdenes pendientes en orden y las marca como enviadas', async () => {
    prisma.outbox.findMany.mockResolvedValue([fila(), fila({ id: 'o2', operacion: 'CANCELAR' })]);
    llamar.mockResolvedValue({ ok: true });
    expect(await svc.procesar()).toBe(2);
    expect(llamar.mock.calls[0][1]).toMatch(/\/interno\/mensajes$/);
    expect(llamar.mock.calls[1][1]).toMatch(/\/interno\/mensajes\/cancelar$/);
    expect(prisma.outbox.update.mock.calls[0][0].data.estado).toBe('ENVIADO');
  });
  it('si Comunicaciones falla, reprograma con espera creciente y conserva el orden', async () => {
    prisma.outbox.findMany.mockResolvedValue([fila(), fila({ id: 'o2' })]);
    llamar.mockRejectedValue(new Error('caído'));
    expect(await svc.procesar(new Date('2027-01-01T00:00:00Z'))).toBe(0);
    expect(prisma.outbox.update).toHaveBeenCalledTimes(1); // no se adelanta la segunda orden
    expect(prisma.outbox.update.mock.calls[0][0].data).toMatchObject({ estado: 'PENDIENTE', intentos: 1, ultimoError: 'caído' });
    expect(prisma.outbox.update.mock.calls[0][0].data.proximoIntento.toISOString()).toBe('2027-01-01T00:00:02.000Z');
  });
  it('al agotar los reintentos la orden queda fallida', async () => {
    prisma.outbox.findMany.mockResolvedValue([fila({ intentos: 7 })]);
    llamar.mockRejectedValue(new Error('caído'));
    await svc.procesar();
    expect(prisma.outbox.update.mock.calls[0][0].data.estado).toBe('FALLIDO');
  });
  it('si la base de datos falla, el ciclo termina sin tumbar el servicio', async () => {
    prisma.outbox.findMany.mockRejectedValue(new Error('Can\'t reach database server'));
    await expect(svc.procesar()).resolves.toBe(0);
    prisma.outbox.findMany.mockResolvedValue([]);
    await expect(svc.procesar()).resolves.toBe(0); // se recupera en el siguiente ciclo
  });
  it('no se solapa con una ejecución en curso', async () => {
    let liberar!: () => void;
    prisma.outbox.findMany.mockReturnValue(new Promise(r => { liberar = () => r([]); }));
    const primera = svc.procesar();
    expect(await svc.procesar()).toBe(0);
    liberar(); await primera;
  });
});
