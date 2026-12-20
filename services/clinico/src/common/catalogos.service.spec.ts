import { BadRequestException, ConflictException } from '@nestjs/common';
import { CATALOGOS_INICIALES, CatalogosService } from './catalogos.service';
import { crearPrismaMock } from '../testing/prisma-mock';

describe('CatalogosService', () => {
  let prisma: any, svc: CatalogosService;
  beforeEach(() => { prisma = crearPrismaMock(); svc = new CatalogosService(prisma); });
  it('al iniciar carga la lista inicial sin pisar lo que la obstetra editó', async () => {
    await svc.onModuleInit();
    const total = Object.values(CATALOGOS_INICIALES).flat().length;
    expect(prisma.catalogo.upsert).toHaveBeenCalledTimes(total);
    expect(prisma.catalogo.upsert.mock.calls[0][0].update).toEqual({});
  });
  it('agrupa por tipo', async () => {
    prisma.catalogo.findMany.mockResolvedValue([{ tipo: 'A', codigo: 'x', etiqueta: 'X' }, { tipo: 'A', codigo: 'y', etiqueta: 'Y' }, { tipo: 'B', codigo: 'z', etiqueta: 'Z' }]);
    expect(Object.keys(await svc.todos())).toEqual(['A', 'B']);
  });
  it('valida que todos los códigos existan', async () => {
    prisma.catalogo.findMany.mockResolvedValue([{ codigo: 'HTA' }]);
    await expect(svc.validar('ANTECEDENTE_PERSONAL', ['HTA'], 'x')).resolves.toBeUndefined();
    await expect(svc.validar('ANTECEDENTE_PERSONAL', ['HTA', 'NOPE'], 'x')).rejects.toThrow(BadRequestException);
    await expect(svc.validar('ANTECEDENTE_PERSONAL', [], 'x')).resolves.toBeUndefined();
  });
  it('agrega un elemento generando su código y evita duplicados', async () => {
    prisma.catalogo.findUnique.mockResolvedValue(null);
    prisma.catalogo.create.mockImplementation(async ({ data }: any) => data);
    expect((await svc.agregar('MOTIVO_CONSULTA', 'Revisión de ecografía')).codigo).toBe('REVISION_DE_ECOGRAFIA');
    prisma.catalogo.findUnique.mockResolvedValue({ id: 'x' });
    await expect(svc.agregar('MOTIVO_CONSULTA', 'Revisión de ecografía')).rejects.toThrow(ConflictException);
    await expect(svc.agregar('MOTIVO_CONSULTA', '¿?')).rejects.toThrow('nombre válido');
  });
  it('etiqueta devuelve null si no existe', async () => {
    prisma.catalogo.findUnique.mockResolvedValue(null);
    expect(await svc.etiqueta('MOTIVO_CONSULTA', 'X')).toBeNull();
  });
});
