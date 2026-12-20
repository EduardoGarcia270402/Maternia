import { AuditoriaService } from './auditoria.service';
import { crearPrismaMock, obstetra } from '../testing/prisma-mock';

describe('AuditoriaService', () => {
  it('registra al actor o al sistema y lista con el servicio de origen', async () => {
    const prisma = crearPrismaMock();
    const svc = new AuditoriaService(prisma);
    await svc.registrar(obstetra, 'X', 'Hizo algo');
    await svc.registrar(null, 'Y', 'Proceso automático');
    expect(prisma.auditoriaComunicaciones.create.mock.calls.map((c: any) => c[0].data.actorNombre)).toEqual([obstetra.nombre, 'Sistema']);
    prisma.auditoriaComunicaciones.findMany.mockResolvedValue([{ id: '1', actorNombre: 'A', accion: 'X', resumen: 'r', creadoAt: new Date() }]);
    expect((await svc.listar())[0]).toMatchObject({ servicio: 'comunicaciones', actor: 'A' });
  });
});
