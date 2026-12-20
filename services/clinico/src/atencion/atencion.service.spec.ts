import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AtencionService } from './atencion.service';
import { actor, crearPrismaMock, d, diaIso } from '../testing/prisma-mock';

const manana = () => new Date(Date.now() + 86400000 * 20).toISOString();

describe('AtencionService (consulta subsecuente)', () => {
  let prisma: any, auditoria: any, catalogos: any, outbox: any, svc: AtencionService;
  const episodio = (extra = {}) => ({ id: 'e1', pacienteId: 'p1', tipo: 'EMBARAZO', metodo: null, estado: 'ACTIVO', inicio: d(diaIso(-60)), ...extra });
  const regla = { id: 'r1', version: 2, intervaloDias: 28, avisoDias: 7, antelacionDias: 2 };
  const dto = (extra: any = {}) => ({ episodioId: 'e1', fecha: diaIso(0), motivo: 'CONTROL_PRENATAL', notas: 'Todo normal (dato ficticio)', ...extra });

  beforeEach(() => {
    prisma = crearPrismaMock();
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    catalogos = { etiqueta: jest.fn().mockResolvedValue('Control prenatal') };
    outbox = { programar: jest.fn().mockResolvedValue({}), cancelar: jest.fn().mockResolvedValue({}) };
    prisma.paciente.findUnique.mockResolvedValue({ id: 'p1', numeroHistoria: 'HC-000001' });
    prisma.episodio.findFirst.mockResolvedValue(episodio());
    prisma.regla.findFirst.mockResolvedValue(regla);
    prisma.consulta.create.mockResolvedValue({ id: 'c1' });
    prisma.recomendacion.create.mockImplementation(async ({ data }: any) => ({ id: 'rec-' + data.texto.length, ...data }));
    prisma.cita.findMany.mockResolvedValue([]);
    prisma.cita.create.mockResolvedValue({ id: 'ci1', pacienteId: 'p1', fecha: new Date(manana()) });
    prisma.eventoSeguimiento.findMany.mockResolvedValue([]);
    prisma.eventoSeguimiento.findUnique.mockResolvedValue(null);
    prisma.eventoSeguimiento.create.mockResolvedValue({ id: 'ev1' });
    svc = new AtencionService(prisma, auditoria, catalogos, outbox);
  });

  it('C01 guarda la consulta, calcula el control con la regla vigente y lo deja pendiente de cita', async () => {
    const r = await svc.registrar('p1', dto(), actor);
    expect(r).toMatchObject({ consultaId: 'c1', eventoId: 'ev1', advertencias: [] });
    const ev = prisma.eventoSeguimiento.create.mock.calls[0][0].data;
    expect(ev).toMatchObject({ episodioId: 'e1', reglaId: 'r1' });
    expect(ev.fechaClinica.toISOString().slice(0, 10)).toBe(diaIso(28));
    expect(prisma.cita.create).not.toHaveBeenCalled();
    expect(prisma.consulta.create.mock.calls[0][0].data.motivo).toBe('Control prenatal');
  });
  it('C02 con próxima cita: crea la cita, confirma el control y programa el recordatorio con la antelación de la regla', async () => {
    const r = await svc.registrar('p1', dto({ proximoControl: { fechaHora: manana() } }), actor);
    expect(r.citaId).toBe('ci1');
    expect(prisma.eventoSeguimiento.update).toHaveBeenCalledWith({ where: { id: 'ev1' }, data: { estado: 'CONFIRMADO', confirmadoPor: actor.nombre } });
    const orden = outbox.programar.mock.calls[0][0];
    expect(orden).toMatchObject({ clave: 'cita:ci1', pacienteId: 'p1', proposito: 'RECORDATORIO' });
    expect(new Date(orden.programarPara).getTime()).toBeCloseTo(new Date(manana()).getTime() - 2 * 86400000, -4);
    expect(orden.texto).not.toMatch(/embarazo|control prenatal/i); // el mensaje no lleva datos clínicos
  });
  it('C03 sin regla vigente no inventa fecha: avisa y registra la cita sin recordatorio (RN-02, RN-07)', async () => {
    prisma.regla.findFirst.mockResolvedValue(null);
    const r = await svc.registrar('p1', dto({ proximoControl: { fechaHora: manana() } }), actor);
    expect(prisma.eventoSeguimiento.create).not.toHaveBeenCalled();
    expect(outbox.programar).not.toHaveBeenCalled();
    expect(r.advertencias).toHaveLength(2);
    expect(r.citaId).toBe('ci1');
  });
  it('C04 las recomendaciones autorizadas se envían a la cola; las internas no', async () => {
    await svc.registrar('p1', dto({ recomendaciones: [{ texto: 'Tomar abundante agua', autorizar: true }, { texto: 'Nota interna', autorizar: false }] }), actor);
    expect(outbox.programar).toHaveBeenCalledTimes(1);
    expect(outbox.programar.mock.calls[0][0]).toMatchObject({ proposito: 'RECOMENDACION', texto: 'Indicación de MATERNIA: Tomar abundante agua' });
    expect(prisma.recomendacion.create.mock.calls[1][0].data).toMatchObject({ estado: 'INTERNA', autorizadaPor: null });
  });
  it('C05 las citas del día pasan a atendidas y su control queda cumplido', async () => {
    prisma.cita.findMany.mockResolvedValue([{ id: 'ci0', eventoId: 'ev0' }]);
    prisma.eventoSeguimiento.findMany.mockResolvedValue([{ id: 'ev0', citas: [] }]);
    await svc.registrar('p1', dto(), actor);
    expect(prisma.cita.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['ci0'] } }, data: { estado: 'ATENDIDA' } });
    expect(prisma.eventoSeguimiento.update).toHaveBeenCalledWith({ where: { id: 'ev0' }, data: { estado: 'CUMPLIDO' } });
  });
  it('C06 un control pendiente que no se cumplió queda reemplazado y se cancelan sus citas y recordatorios', async () => {
    prisma.eventoSeguimiento.findMany.mockResolvedValue([{ id: 'evOld', citas: [{ id: 'ciOld' }] }]);
    await svc.registrar('p1', dto(), actor);
    expect(prisma.eventoSeguimiento.update).toHaveBeenCalledWith({ where: { id: 'evOld' }, data: { estado: 'REEMPLAZADO' } });
    expect(prisma.cita.update).toHaveBeenCalledWith({ where: { id: 'ciOld' }, data: { estado: 'ANULADA', motivoCambio: expect.any(String) } });
    expect(outbox.cancelar).toHaveBeenCalledWith({ clave: 'cita:ciOld', motivo: expect.any(String) }, prisma);
  });
  it('C07 un cálculo repetido para la misma fecha reutiliza el control (idempotencia, RN-04)', async () => {
    prisma.eventoSeguimiento.findUnique.mockResolvedValue({ id: 'evPrev' });
    prisma.eventoSeguimiento.update.mockResolvedValue({ id: 'evPrev' });
    const r = await svc.registrar('p1', dto(), actor);
    expect(prisma.eventoSeguimiento.create).not.toHaveBeenCalled();
    expect(r.eventoId).toBe('evPrev');
  });
  it.each([
    ['fecha futura', { fecha: diaIso(2) }, 'no puede ser futura'],
    ['fecha anterior al episodio', { fecha: diaIso(-100) }, 'anterior al inicio'],
    ['próxima cita en el pasado', { proximoControl: { fechaHora: new Date(Date.now() - 1000).toISOString() } }, 'futuras']
  ])('C08 rechaza %s', async (_n, extra, mensaje) => {
    await expect(svc.registrar('p1', dto(extra), actor)).rejects.toThrow(mensaje);
    expect(prisma.consulta.create).not.toHaveBeenCalled();
  });
  it('C09 rechaza motivos fuera de lista, episodios cerrados o ajenos y pacientes inexistentes', async () => {
    catalogos.etiqueta.mockResolvedValueOnce(null);
    await expect(svc.registrar('p1', dto(), actor)).rejects.toThrow(BadRequestException);
    prisma.episodio.findFirst.mockResolvedValue(episodio({ estado: 'CERRADO' }));
    await expect(svc.registrar('p1', dto(), actor)).rejects.toThrow(ConflictException);
    prisma.episodio.findFirst.mockResolvedValue(null);
    await expect(svc.registrar('p1', dto(), actor)).rejects.toThrow('episodio de esta paciente');
    prisma.paciente.findUnique.mockResolvedValue(null);
    await expect(svc.registrar('p1', dto(), actor)).rejects.toThrow(NotFoundException);
  });
  it('C10 la bitácora no guarda texto clínico', async () => {
    await svc.registrar('p1', dto(), actor);
    expect(auditoria.registrar.mock.calls[0][3]).toBe('Registró una consulta en la historia HC-000001');
  });

  describe('proximoControl', () => {
    it('devuelve la fecha y la versión de la regla', async () => {
      const r: any = await svc.proximoControl('p1', 'e1', '2027-01-01');
      expect(r).toMatchObject({ fechaClinica: '2027-01-29', fechaAviso: '2027-01-22', regla: { version: 2 } });
    });
    it('sin regla pide configuración en lugar de inventar una fecha', async () => {
      prisma.regla.findFirst.mockResolvedValue(null);
      const r: any = await svc.proximoControl('p1', 'e1', '2027-01-01');
      expect(r.regla).toBeNull();
      expect(r.mensaje).toMatch(/configuración/);
      expect(r).not.toHaveProperty('fechaClinica');
    });
    it('valida la fecha y el episodio', async () => {
      await expect(svc.proximoControl('p1', 'e1', 'ayer')).rejects.toThrow(BadRequestException);
      prisma.episodio.findFirst.mockResolvedValue(null);
      await expect(svc.proximoControl('p1', 'e1', '2027-01-01')).rejects.toThrow(NotFoundException);
    });
  });

  describe('corregir (RNF-02)', () => {
    beforeEach(() => prisma.consulta.findUnique.mockResolvedValue({ id: 'c1', motivo: 'Control prenatal', notas: 'Texto original', paciente: { numeroHistoria: 'HC-000001' } }));
    it('conserva el valor anterior, el motivo y la autora de cada cambio', async () => {
      await svc.corregir('c1', { motivoCorreccion: 'Error de transcripción', notas: 'Texto corregido' }, actor);
      expect(prisma.correccion.createMany.mock.calls[0][0].data).toEqual([expect.objectContaining({ entidad: 'Consulta', campo: 'notas', anterior: 'Texto original', nuevo: 'Texto corregido', motivo: 'Error de transcripción', autorId: actor.id })]);
    });
    it('rechaza una corrección sin cambios, con motivo fuera de lista o de una consulta inexistente', async () => {
      await expect(svc.corregir('c1', { motivoCorreccion: 'Sin cambios aquí', notas: 'Texto original' }, actor)).rejects.toThrow('No hay cambios');
      catalogos.etiqueta.mockResolvedValueOnce(null);
      await expect(svc.corregir('c1', { motivoCorreccion: 'Motivo malo', motivo: 'XX' }, actor)).rejects.toThrow('motivo de consulta');
      prisma.consulta.findUnique.mockResolvedValue(null);
      await expect(svc.corregir('c1', { motivoCorreccion: 'No existe', notas: 'x' }, actor)).rejects.toThrow(NotFoundException);
    });
    it('puede cambiar el motivo por otro de la lista', async () => {
      catalogos.etiqueta.mockResolvedValue('Consulta por molestia');
      await svc.corregir('c1', { motivoCorreccion: 'Motivo equivocado', motivo: 'MOLESTIA' }, actor);
      expect(prisma.consulta.update.mock.calls[0][0].data.motivo).toBe('Consulta por molestia');
    });
  });

  describe('autorizarRecomendacion', () => {
    it('autoriza una recomendación interna y la manda a Comunicaciones', async () => {
      prisma.recomendacion.findUnique.mockResolvedValue({ id: 'rec1', texto: 'Reposo', estado: 'INTERNA', consulta: { pacienteId: 'p1', paciente: { numeroHistoria: 'HC-000001' } } });
      await svc.autorizarRecomendacion('rec1', actor);
      expect(outbox.programar.mock.calls[0][0]).toMatchObject({ clave: 'rec:rec1', proposito: 'RECOMENDACION' });
    });
    it('rechaza lo ya autorizado y lo inexistente', async () => {
      prisma.recomendacion.findUnique.mockResolvedValue({ estado: 'AUTORIZADA' });
      await expect(svc.autorizarRecomendacion('rec1', actor)).rejects.toThrow(ConflictException);
      prisma.recomendacion.findUnique.mockResolvedValue(null);
      await expect(svc.autorizarRecomendacion('rec1', actor)).rejects.toThrow(NotFoundException);
    });
  });

  describe('listar', () => {
    it('indica cuántas correcciones tiene cada consulta', async () => {
      prisma.consulta.findMany.mockResolvedValue([{ id: 'c1', fecha: d('2027-01-01'), motivo: 'm', notas: 'n', autor: 'a', episodio: {}, recomendaciones: [{ id: 'r', texto: 't', estado: 'INTERNA', autorizadaPor: null }] }]);
      prisma.correccion.groupBy.mockResolvedValue([{ entidadId: 'c1', _count: 2 }]);
      expect((await svc.listar('p1'))[0]).toMatchObject({ correcciones: 2, fecha: '2027-01-01' });
    });
  });
});
