import { ConflictException } from '@nestjs/common';
import { EpisodiosService } from './episodios.service';
import { actor, crearPrismaMock, d, diaIso } from '../testing/prisma-mock';

describe('EpisodiosService (RN-09: un solo episodio activo)', () => {
  let prisma: any, auditoria: any, catalogos: any, outbox: any, svc: EpisodiosService;
  const paciente = { id: 'p1', numeroHistoria: 'HC-000001' };
  beforeEach(() => {
    prisma = crearPrismaMock();
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    catalogos = { validar: jest.fn().mockResolvedValue(undefined), etiqueta: jest.fn().mockResolvedValue('Parto vaginal') };
    outbox = { cancelar: jest.fn().mockResolvedValue({}) };
    prisma.paciente.findUnique.mockResolvedValue(paciente);
    prisma.episodio.findFirst.mockResolvedValue(null);
    prisma.episodio.create.mockResolvedValue({ id: 'e2' });
    prisma.cita.findMany.mockResolvedValue([]);
    svc = new EpisodiosService(prisma, auditoria, catalogos, outbox);
  });
  const embarazo = (extra = {}) => ({ tipo: 'EMBARAZO' as const, fum: diaIso(-50), ...extra });

  describe('abrir', () => {
    it('C01 abre un embarazo con FUM', async () => {
      expect(await svc.abrir('p1', embarazo(), actor)).toEqual({ id: 'e2' });
      expect(prisma.episodio.create.mock.calls[0][0].data).toMatchObject({ pacienteId: 'p1', tipo: 'EMBARAZO', metodo: null });
    });
    it('C02 abre planificación con un método del catálogo', async () => {
      await svc.abrir('p1', { tipo: 'PLANIFICACION', metodo: 'DIU' }, actor);
      expect(catalogos.validar).toHaveBeenCalledWith('METODO_PLANIFICACION', ['DIU'], expect.any(String));
      expect(prisma.episodio.create.mock.calls[0][0].data.metodo).toBe('DIU');
    });
    it('C03 con un embarazo activo no abre ni otro embarazo ni planificación', async () => {
      prisma.episodio.findFirst.mockResolvedValue({ id: 'e1', tipo: 'EMBARAZO', pacienteId: 'p1' });
      await expect(svc.abrir('p1', embarazo(), actor)).rejects.toThrow('embarazo activo');
      await expect(svc.abrir('p1', { tipo: 'PLANIFICACION', metodo: 'DIU' }, actor)).rejects.toThrow(ConflictException);
      expect(prisma.episodio.create).not.toHaveBeenCalled();
    });
    it('C04 con planificación activa no abre otra planificación', async () => {
      prisma.episodio.findFirst.mockResolvedValue({ id: 'e1', tipo: 'PLANIFICACION', pacienteId: 'p1' });
      await expect(svc.abrir('p1', { tipo: 'PLANIFICACION', metodo: 'DIU' }, actor)).rejects.toThrow('ya tiene planificación');
    });
    it('C05 un embarazo sobre planificación activa pide cerrarla y, confirmado, la cierra con motivo «Embarazo»', async () => {
      prisma.episodio.findFirst.mockResolvedValue({ id: 'e1', tipo: 'PLANIFICACION', pacienteId: 'p1' });
      const error: any = await svc.abrir('p1', embarazo(), actor).catch(e => e);
      expect(error.getResponse()).toMatchObject({ requiereCierre: true });
      await svc.abrir('p1', embarazo({ cerrarPlanificacion: true }), actor);
      expect(prisma.episodio.update.mock.calls[0][0]).toMatchObject({ where: { id: 'e1' }, data: { estado: 'CERRADO', cierreMotivo: 'EMBARAZO' } });
      expect(prisma.eventoSeguimiento.updateMany).toHaveBeenCalled();
    });
    it.each([
      ['embarazo sin FUM', { tipo: 'EMBARAZO' }, 'última menstruación'],
      ['FUM futura', embarazo({ fum: diaIso(5) }), 'futura'],
      ['planificación sin método', { tipo: 'PLANIFICACION' }, 'método'],
      ['inicio futuro', embarazo({ inicio: diaIso(2) }), 'no puede ser futura']
    ])('C06 rechaza %s', async (_n, dto, mensaje) => {
      await expect(svc.abrir('p1', dto as any, actor)).rejects.toThrow(mensaje);
    });
    it('C07 404 si la paciente no existe', async () => {
      prisma.paciente.findUnique.mockResolvedValue(null);
      await expect(svc.abrir('x', embarazo(), actor)).rejects.toThrow('No se encontró');
    });
  });

  describe('cerrar', () => {
    const activo = (extra = {}) => ({ id: 'e1', pacienteId: 'p1', tipo: 'EMBARAZO', estado: 'ACTIVO', inicio: d(diaIso(-60)), paciente, ...extra });
    beforeEach(() => prisma.episodio.findUnique.mockResolvedValue(activo()));
    it('cierra, anula el seguimiento pendiente y cancela los recordatorios de las citas', async () => {
      prisma.cita.findMany.mockResolvedValue([{ id: 'c1' }, { id: 'c2' }]);
      await svc.cerrar('e1', { motivo: 'PARTO' }, actor);
      expect(prisma.eventoSeguimiento.updateMany.mock.calls[0][0].data).toEqual({ estado: 'ANULADO' });
      expect(prisma.cita.update).toHaveBeenCalledTimes(2);
      expect(outbox.cancelar).toHaveBeenCalledWith({ clave: 'cita:c1', motivo: 'Episodio cerrado' }, prisma);
      expect(auditoria.registrar).toHaveBeenCalled();
    });
    it('usa el catálogo de cierre según el tipo de episodio', async () => {
      await svc.cerrar('e1', { motivo: 'PARTO' }, actor);
      expect(catalogos.etiqueta).toHaveBeenCalledWith('CIERRE_EMBARAZO', 'PARTO');
      prisma.episodio.findUnique.mockResolvedValue(activo({ tipo: 'PLANIFICACION' }));
      await svc.cerrar('e1', { motivo: 'ABANDONO' }, actor);
      expect(catalogos.etiqueta).toHaveBeenLastCalledWith('CIERRE_PLANIFICACION', 'ABANDONO');
    });
    it('rechaza motivos fuera de lista, episodios cerrados y fechas imposibles', async () => {
      catalogos.etiqueta.mockResolvedValueOnce(null);
      await expect(svc.cerrar('e1', { motivo: 'XX' }, actor)).rejects.toThrow('motivo de cierre');
      prisma.episodio.findUnique.mockResolvedValue(activo({ estado: 'CERRADO' }));
      await expect(svc.cerrar('e1', { motivo: 'PARTO' }, actor)).rejects.toThrow('ya está cerrado');
      prisma.episodio.findUnique.mockResolvedValue(activo());
      await expect(svc.cerrar('e1', { motivo: 'PARTO', fecha: diaIso(3) }, actor)).rejects.toThrow('futura');
      await expect(svc.cerrar('e1', { motivo: 'PARTO', fecha: diaIso(-90) }, actor)).rejects.toThrow('anterior al inicio');
      prisma.episodio.findUnique.mockResolvedValue(null);
      await expect(svc.cerrar('e1', { motivo: 'PARTO' }, actor)).rejects.toThrow('No se encontró');
    });
  });
});
