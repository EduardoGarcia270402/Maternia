import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SeguimientoService } from './seguimiento.service';
import { recordatorioDeCita } from './recordatorios';
import { actor, crearPrismaMock, d, diaIso, enfermera } from '../testing/prisma-mock';

const futura = (dias = 10) => new Date(Date.now() + dias * 86400000).toISOString();

describe('SeguimientoService (bandeja y citas)', () => {
  let prisma: any, auditoria: any, outbox: any, svc: SeguimientoService;
  const evento = (extra = {}) => ({ id: 'ev1', estado: 'VIGENTE', regla: { antelacionDias: 2, avisoDias: 5, version: 1 }, episodio: { id: 'e1', estado: 'ACTIVO', pacienteId: 'p1', tipo: 'EMBARAZO', metodo: null, paciente: { id: 'p1', nombres: 'Ana', apellidos: 'Mena', numeroHistoria: 'HC-000001' } }, ...extra });
  const cita = (extra = {}) => ({ id: 'ci1', pacienteId: 'p1', eventoId: 'ev1', estado: 'CONFIRMADA', fecha: new Date(futura()), paciente: { numeroHistoria: 'HC-000001' }, evento: { regla: { antelacionDias: 2 } }, ...extra });

  beforeEach(() => {
    prisma = crearPrismaMock();
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    outbox = { programar: jest.fn().mockResolvedValue({}), cancelar: jest.fn().mockResolvedValue({}) };
    svc = new SeguimientoService(prisma, auditoria, outbox);
  });

  describe('bandeja', () => {
    it('ordena por fecha y marca el semáforo por tiempo (verde, amarillo, rojo)', async () => {
      const fila = (id: string, dias: number) => ({ id, estado: 'VIGENTE', fechaClinica: d(diaIso(dias)), fechaAviso: d(diaIso(dias - 5)), regla: { avisoDias: 5, version: 1 }, episodio: { id: 'e', tipo: 'EMBARAZO', metodo: null, paciente: { id: 'p', nombres: 'Ana', apellidos: 'Mena', numeroHistoria: 'HC-1' } }, citas: [] });
      prisma.eventoSeguimiento.findMany.mockResolvedValue([fila('a', -2), fila('b', 3), fila('c', 30)]);
      const r = await svc.bandeja();
      expect(r.map(x => x.semaforo)).toEqual(['ROJO', 'AMARILLO', 'VERDE']);
      expect(r[0].paciente.nombre).toBe('Ana Mena');
    });
  });

  describe('agendar', () => {
    beforeEach(() => { prisma.eventoSeguimiento.findUnique.mockResolvedValue(evento()); prisma.cita.create.mockResolvedValue({ id: 'ci1', pacienteId: 'p1', fecha: new Date(futura()) }); });
    it('crea la cita, confirma el control y programa el recordatorio', async () => {
      expect(await svc.agendar('ev1', futura(), actor)).toEqual({ id: 'ci1' });
      expect(prisma.eventoSeguimiento.update).toHaveBeenCalledWith({ where: { id: 'ev1' }, data: { estado: 'CONFIRMADO', confirmadoPor: actor.nombre } });
      expect(outbox.programar.mock.calls[0][0].clave).toBe('cita:ci1');
    });
    it('rechaza controles ya confirmados, episodios cerrados, fechas pasadas e inexistentes', async () => {
      prisma.eventoSeguimiento.findUnique.mockResolvedValue(evento({ estado: 'CONFIRMADO' }));
      await expect(svc.agendar('ev1', futura(), actor)).rejects.toThrow(ConflictException);
      prisma.eventoSeguimiento.findUnique.mockResolvedValue(evento());
      await expect(svc.agendar('ev1', new Date(Date.now() - 1000).toISOString(), actor)).rejects.toThrow('futuras');
      prisma.eventoSeguimiento.findUnique.mockResolvedValue(null);
      await expect(svc.agendar('ev1', futura(), actor)).rejects.toThrow(NotFoundException);
    });
  });

  describe('citas', () => {
    beforeEach(() => prisma.cita.findUnique.mockResolvedValue(cita()));
    it('reprogramar: marca la anterior, crea otra ligada y reemplaza el recordatorio', async () => {
      prisma.cita.create.mockResolvedValue({ id: 'ci2', pacienteId: 'p1', fecha: new Date(futura(15)) });
      await svc.reprogramar('ci1', futura(15), 'La paciente pidió otro día', actor);
      expect(prisma.cita.update).toHaveBeenCalledWith({ where: { id: 'ci1' }, data: { estado: 'REPROGRAMADA', motivoCambio: 'La paciente pidió otro día' } });
      expect(prisma.cita.create.mock.calls[0][0].data.reemplazaId).toBe('ci1');
      expect(outbox.cancelar).toHaveBeenCalledWith({ clave: 'cita:ci1', motivo: expect.any(String) }, prisma);
      expect(outbox.programar.mock.calls[0][0].clave).toBe('cita:ci2');
    });
    it('anular: cancela el recordatorio y devuelve el control a «sin cita»', async () => {
      await svc.anular('ci1', 'La paciente no puede asistir', actor);
      expect(outbox.cancelar).toHaveBeenCalled();
      expect(prisma.eventoSeguimiento.updateMany).toHaveBeenCalledWith({ where: { id: 'ev1', estado: 'CONFIRMADO' }, data: { estado: 'VIGENTE', confirmadoPor: null } });
    });
    it('solo se modifican citas confirmadas', async () => {
      prisma.cita.findUnique.mockResolvedValue(cita({ estado: 'ATENDIDA' }));
      await expect(svc.anular('ci1', 'Motivo válido', actor)).rejects.toThrow('confirmadas');
      prisma.cita.findUnique.mockResolvedValue(null);
      await expect(svc.anular('ci1', 'Motivo válido', actor)).rejects.toThrow(NotFoundException);
    });
    it('no asistió: solo si la cita ya ocurrió', async () => {
      await expect(svc.noAsistio('ci1', actor)).rejects.toThrow('aún no ocurrió');
      prisma.cita.findUnique.mockResolvedValue(cita({ fecha: new Date(Date.now() - 3600000) }));
      await svc.noAsistio('ci1', actor);
      expect(prisma.cita.update).toHaveBeenCalledWith({ where: { id: 'ci1' }, data: { estado: 'NO_ASISTIO' } });
    });
    it('una cita suelta se guarda sin recordatorio y lo advierte', async () => {
      prisma.paciente.findUnique.mockResolvedValue({ id: 'p1', numeroHistoria: 'HC-000001' });
      prisma.cita.create.mockResolvedValue({ id: 'ci9' });
      const r = await svc.crearSuelta('p1', futura(), actor);
      expect(r.advertencia).toMatch(/recordatorio/);
      expect(outbox.programar).not.toHaveBeenCalled();
      prisma.paciente.findUnique.mockResolvedValue(null);
      await expect(svc.crearSuelta('x', futura(), actor)).rejects.toThrow(NotFoundException);
    });
  });

  describe('listados', () => {
    it('citas valida el rango', async () => {
      await expect(svc.citas('ayer', undefined)).rejects.toThrow(BadRequestException);
      await expect(svc.citas('2027-02-02', '2027-02-01')).rejects.toThrow(BadRequestException);
    });
    it('citas devuelve el nombre de la paciente', async () => {
      prisma.cita.findMany.mockResolvedValue([{ id: 'c', fecha: new Date(), estado: 'CONFIRMADA', paciente: { id: 'p', nombres: 'Ana', apellidos: 'Mena', numeroHistoria: 'HC-1' } }]);
      expect((await svc.citas())[0].paciente?.nombre).toBe('Ana Mena');
    });
    it('el inicio de enfermería no incluye seguimiento clínico', async () => {
      prisma.cita.findMany.mockResolvedValue([]);
      expect((await svc.inicio(enfermera)).seguimiento).toBeNull();
      expect(prisma.eventoSeguimiento.findMany).not.toHaveBeenCalled();
    });
    it('el inicio de la obstetra resume vencidos, próximos y sin cita', async () => {
      prisma.cita.findMany.mockResolvedValue([]);
      const fila = (dias: number, estado: string) => ({ id: 'x' + dias, estado, fechaClinica: d(diaIso(dias)), fechaAviso: d(diaIso(dias)), regla: { avisoDias: 5, version: 1 }, episodio: { id: 'e', tipo: 'EMBARAZO', metodo: null, paciente: { id: 'p', nombres: 'A', apellidos: 'B', numeroHistoria: 'H' } }, citas: [] });
      prisma.eventoSeguimiento.findMany.mockResolvedValue([fila(-1, 'VIGENTE'), fila(2, 'CONFIRMADO'), fila(40, 'VIGENTE')]);
      const r: any = await svc.inicio(actor);
      expect(r.seguimiento).toMatchObject({ vencidos: 1, proximos: 1, sinCita: 2 });
      expect(r.seguimiento.destacados).toHaveLength(2);
    });
    it('un control vencido con cita futura no cuenta como pendiente de atender', async () => {
      prisma.cita.findMany.mockResolvedValue([]);
      const fila = (id: string, cita: any) => ({ id, estado: 'CONFIRMADO', fechaClinica: d(diaIso(-3)), fechaAviso: d(diaIso(-8)), regla: { avisoDias: 5, version: 1 }, episodio: { id: 'e', tipo: 'EMBARAZO', metodo: null, paciente: { id: 'p', nombres: 'A', apellidos: 'B', numeroHistoria: 'H' } }, citas: cita ? [cita] : [] });
      prisma.eventoSeguimiento.findMany.mockResolvedValue([fila('conCita', { id: 'c', fecha: new Date(Date.now() + 86400000) }), fila('sinCita', null)]);
      const r: any = await svc.inicio(actor);
      expect(r.seguimiento.vencidos).toBe(1);
      expect(r.seguimiento.destacados.map((x: any) => x.id)).toEqual(['sinCita']);
    });
    it('deLaPaciente reúne controles y citas', async () => {
      prisma.eventoSeguimiento.findMany.mockResolvedValue([{ id: 'ev', estado: 'CUMPLIDO', fechaReferencia: d('2027-01-01'), fechaClinica: d('2027-01-29'), fechaAviso: d('2027-01-24'), regla: { avisoDias: 5, version: 1 }, episodio: { tipo: 'EMBARAZO', metodo: null } }]);
      prisma.cita.findMany.mockResolvedValue([]);
      const r = await svc.deLaPaciente('p1');
      expect(r.eventos[0]).toMatchObject({ estado: 'CUMPLIDO', semaforo: null });
    });
  });

  describe('recordatorioDeCita', () => {
    const base = { id: 'c1', pacienteId: 'p1', fecha: new Date('2027-03-10T15:30:00Z') };
    it('programa con la antelación aprobada y sin datos clínicos', () => {
      const m = recordatorioDeCita(base, 2, new Date('2027-03-01T00:00:00Z'));
      expect(m.programarPara).toBe('2027-03-08T15:30:00.000Z');
      expect(m.texto).toContain('marzo de 2027');
      expect(m.texto).toContain('10:30');
    });
    it('si la antelación ya pasó, se programa de inmediato', () => {
      const ahora = new Date('2027-03-09T00:00:00Z');
      expect(recordatorioDeCita(base, 5, ahora).programarPara).toBe(ahora.toISOString());
    });
  });
});
