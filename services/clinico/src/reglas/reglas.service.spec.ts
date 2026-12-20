import { UnprocessableEntityException } from '@nestjs/common';
import { ReglasService, reglaVigente } from './reglas.service';
import { actor, crearPrismaMock, d, diaIso } from '../testing/prisma-mock';

describe('ReglasService', () => {
  let prisma: any, auditoria: any, catalogos: any, svc: ReglasService;
  beforeEach(() => {
    prisma = crearPrismaMock();
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    catalogos = { validar: jest.fn().mockResolvedValue(undefined), todos: jest.fn().mockResolvedValue({ METODO_PLANIFICACION: [{ codigo: 'DIU', etiqueta: 'Dispositivo intrauterino' }] }) };
    prisma.regla.findFirst.mockResolvedValue(null);
    prisma.regla.create.mockResolvedValue({ id: 'r1', version: 1 });
    svc = new ReglasService(prisma, auditoria, catalogos);
  });
  const base = { tipo: 'EMBARAZO' as const, intervaloDias: 28, avisoDias: 7, antelacionDias: 2, vigenteDesde: '2027-01-01', confirmar: true as const };

  it('C01 simula casos de referencia: coinciden y no coinciden', () => {
    const r = svc.simular({ ...base, casos: [{ fechaReferencia: '2027-01-01', fechaClinicaEsperada: '2027-01-29' }, { fechaReferencia: '2027-01-01', fechaClinicaEsperada: '2027-01-30' }] });
    expect(r.resultados.map(x => x.coincide)).toEqual([true, false]);
    expect(r.todosCoinciden).toBe(false);
    expect(r.resultados[0].avisoCalculado).toBe('2027-01-22');
  });
  it('C02 el caso puede verificar también la fecha de aviso', () => {
    const r = svc.simular({ ...base, casos: [{ fechaReferencia: '2027-01-01', fechaClinicaEsperada: '2027-01-29', fechaAvisoEsperada: '2027-01-21' }] });
    expect(r.todosCoinciden).toBe(false);
  });
  it('C03 una fecha inexistente en un caso es un error de validación, no un fallo del servidor', () => {
    expect(() => svc.simular({ ...base, casos: [{ fechaReferencia: '2027-02-31', fechaClinicaEsperada: '2027-03-01' }] })).toThrow('fecha inválida');
  });
  it('C04 crea la versión 1 de una regla nueva', async () => {
    const r = await svc.crear(base, actor);
    expect(r).toEqual({ id: 'r1', version: 1 });
    expect(prisma.regla.create.mock.calls[0][0].data).toMatchObject({ tipo: 'EMBARAZO', metodo: '', version: 1, creadaPorId: actor.id });
  });
  it('C05 una versión nueva cierra la anterior el día previo a su vigencia', async () => {
    prisma.regla.findFirst.mockResolvedValue({ id: 'r0', version: 3, vigenteDesde: d('2026-06-01') });
    prisma.regla.create.mockResolvedValue({ id: 'r4', version: 4 });
    await svc.crear(base, actor);
    expect(prisma.regla.update).toHaveBeenCalledWith({ where: { id: 'r0' }, data: { vigenteHasta: d('2026-12-31') } });
    expect(prisma.regla.create.mock.calls[0][0].data.version).toBe(4);
  });
  it('C06 la nueva versión no puede empezar antes que la anterior', async () => {
    prisma.regla.findFirst.mockResolvedValue({ id: 'r0', version: 1, vigenteDesde: d('2027-01-01') });
    await expect(svc.crear(base, actor)).rejects.toThrow('después de la versión anterior');
  });
  it('C07 no activa una regla si algún caso de referencia no coincide', async () => {
    await expect(svc.crear({ ...base, casos: [{ fechaReferencia: '2027-01-01', fechaClinicaEsperada: '2027-02-01' }] }, actor)).rejects.toThrow(UnprocessableEntityException);
    expect(prisma.regla.create).not.toHaveBeenCalled();
  });
  it.each([
    ['planificación sin método', { tipo: 'PLANIFICACION' as const }, 'método'],
    ['embarazo con método', { metodo: 'DIU' }, 'no lleva método'],
    ['aviso mayor que el intervalo', { avisoDias: 40 }, 'aviso no puede ser mayor']
  ])('C08 rechaza %s', async (_n, extra, mensaje) => {
    await expect(svc.crear({ ...base, ...extra }, actor)).rejects.toThrow(mensaje);
  });
  it('C09 la regla de planificación valida el método contra el catálogo', async () => {
    await svc.crear({ ...base, tipo: 'PLANIFICACION', metodo: 'DIU' }, actor);
    expect(catalogos.validar).toHaveBeenCalledWith('METODO_PLANIFICACION', ['DIU'], expect.any(String));
    expect(prisma.regla.create.mock.calls[0][0].data.metodo).toBe('DIU');
  });
  it('C10 listar deriva el estado de la vigencia y la etiqueta del método', async () => {
    prisma.regla.findMany.mockResolvedValue([
      { id: 'a', tipo: 'PLANIFICACION', metodo: 'DIU', version: 1, vigenteDesde: d('2026-01-01'), vigenteHasta: d('2026-02-01'), casos: [] },
      { id: 'b', tipo: 'PLANIFICACION', metodo: 'DIU', version: 2, vigenteDesde: d('2026-02-02'), vigenteHasta: null, casos: [] },
      { id: 'c', tipo: 'EMBARAZO', metodo: '', version: 1, vigenteDesde: d(diaIso(30)), vigenteHasta: null, casos: [] }
    ]);
    const r = await svc.listar();
    expect(r.map(x => x.estado)).toEqual(['CERRADA', 'VIGENTE', 'PROGRAMADA']);
    expect(r[0].metodoEtiqueta).toBe('Dispositivo intrauterino');
    expect(r[2].metodo).toBeNull();
  });
  it('C11 reglaVigente busca por tipo, método y fecha; el embarazo ignora el método', async () => {
    await reglaVigente(prisma, 'EMBARAZO', 'DIU', '2027-03-01');
    expect(prisma.regla.findFirst.mock.calls[0][0].where.metodo).toBe('');
    await reglaVigente(prisma, 'PLANIFICACION', 'DIU', '2027-03-01');
    expect(prisma.regla.findFirst.mock.calls[1][0].where.metodo).toBe('DIU');
  });
});
