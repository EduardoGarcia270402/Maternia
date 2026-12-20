import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PacientesService, validPhoto } from './pacientes.service';
import { actor, crearPrismaMock, d, diaIso, enfermera } from '../testing/prisma-mock';

const PNG = 'data:image/png;base64,' + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(20)]).toString('base64');
const dto = (extra: any = {}): any => ({
  consentimientoDatos: true, tipoDocumento: 'CEDULA', documento: '1713175071', nombres: 'Ana Lucía', apellidos: 'Mena Ríos', fechaNacimiento: '1996-04-12',
  antecedentes: { motivoIngreso: 'EMBARAZO', gestas: 2, partos: 1, cesareas: 0, abortos: 0, fum: diaIso(-60), personales: [], familiares: [], alergias: 'Ninguna conocida' }, ...extra
});
const existente = (extra = {}) => ({ id: 'p0', numeroHistoria: 'HC-000001', tipoDocumento: 'CEDULA', documento: '1713175071', nombres: 'Ana', apellidos: 'Mena Ríos', fechaNacimiento: d('1996-04-12'), ...extra });

describe('PacientesService', () => {
  let prisma: any, auditoria: any, catalogos: any, svc: PacientesService;
  beforeEach(() => {
    prisma = crearPrismaMock();
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    catalogos = { validar: jest.fn().mockResolvedValue(undefined) };
    prisma.paciente.findUnique.mockResolvedValue(null);
    prisma.paciente.findMany.mockResolvedValue([]);
    prisma.paciente.create.mockResolvedValue({ id: 'p1', numeroHistoria: 'HC-000007' });
    prisma.$queryRaw.mockResolvedValue([{ n: 7n }]);
    svc = new PacientesService(prisma, auditoria, catalogos);
  });

  describe('crear', () => {
    it('C01 registra la paciente con número de historia generado, consentimiento y episodio de embarazo', async () => {
      const r = await svc.crear(dto(), enfermera);
      expect(r).toEqual({ id: 'p1', numeroHistoria: 'HC-000007' });
      const data = prisma.paciente.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ numeroHistoria: 'HC-000007', consentimientoPorId: enfermera.id, consentimientoVersion: expect.any(String) });
      expect(prisma.episodio.create.mock.calls[0][0].data).toMatchObject({ pacienteId: 'p1', tipo: 'EMBARAZO' });
      expect(auditoria.registrar.mock.calls[0][3]).not.toMatch(/Ana|Mena/); // la bitácora no lleva nombres ni datos clínicos
    });
    it('C02 la planificación no abre episodio: la obstetra elige el método', async () => {
      await svc.crear(dto({ antecedentes: { ...dto().antecedentes, motivoIngreso: 'PLANIFICACION', fum: undefined } }), enfermera);
      expect(prisma.episodio.create).not.toHaveBeenCalled();
    });
    it.each([
      ['cédula inválida', { documento: '1234567890' }, 'cédula no es válida'],
      ['pasaporte inválido', { tipoDocumento: 'PASAPORTE', documento: '12' }, 'pasaporte'],
      ['menor de 10 años', { fechaNacimiento: diaIso(-365 * 5) }, 'entre 10 y 60'],
      ['fecha inexistente', { fechaNacimiento: '2000-02-31' }, 'fecha de nacimiento'],
      ['foto no válida', { foto: 'data:image/png;base64,AAAA' }, 'foto']
    ])('C03 rechaza %s', async (_n, extra, mensaje) => {
      await expect(svc.crear(dto(extra), enfermera)).rejects.toThrow(mensaje);
      expect(prisma.paciente.create).not.toHaveBeenCalled();
    });
    it('C04 acepta una foto PNG válida', async () => {
      await svc.crear(dto({ foto: PNG }), enfermera);
      expect(prisma.paciente.create.mock.calls[0][0].data.foto).toBe(PNG);
    });
    it.each([
      ['partos que superan las gestas', { gestas: 1, partos: 2 }, 'gestas anteriores'],
      ['embarazo sin FUM', { fum: undefined }, 'última menstruación'],
      ['FUM futura', { fum: diaIso(3) }, 'no puede ser futura'],
      ['FUM de hace más de 45 semanas', { fum: diaIso(-400) }, '45 semanas']
    ])('C05 rechaza antecedentes con %s', async (_n, ant, mensaje) => {
      await expect(svc.crear(dto({ antecedentes: { ...dto().antecedentes, ...ant } }), enfermera)).rejects.toThrow(mensaje);
    });
    it('C06 un documento repetido devuelve la ficha existente y no crea otra', async () => {
      prisma.paciente.findUnique.mockResolvedValue(existente());
      const error: any = await svc.crear(dto(), enfermera).catch(e => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(error.getResponse()).toMatchObject({ pacienteId: 'p0', numeroHistoria: 'HC-000001' });
    });
    it('C07 una paciente muy parecida exige confirmación con motivo', async () => {
      prisma.paciente.findMany.mockResolvedValue([existente({ documento: '0000000000', nombres: 'ANA María', apellidos: 'mena rios' })]);
      const error: any = await svc.crear(dto(), enfermera).catch(e => e);
      expect(error.getResponse()).toMatchObject({ requiereConfirmacion: true });
      await svc.crear(dto({ confirmarDuplicado: 'Es su hermana gemela, otra cédula' }), enfermera);
      expect(auditoria.registrar.mock.calls[0][3]).toContain('posible duplicado confirmado');
    });
    it('C08 los antecedentes se validan contra el catálogo', async () => {
      catalogos.validar.mockRejectedValueOnce(new BadRequestException('no existe'));
      await expect(svc.crear(dto(), enfermera)).rejects.toThrow('no existe');
    });
  });

  describe('buscar y duplicados', () => {
    it('busca por todas las palabras y calcula la edad', async () => {
      prisma.paciente.findMany.mockResolvedValue([{ ...existente(), episodios: [{ tipo: 'EMBARAZO' }] }]);
      const r = await svc.buscar('  Ana  MENA ');
      expect(prisma.paciente.findMany.mock.calls[0][0].where.AND).toHaveLength(2);
      expect(r[0]).toMatchObject({ numeroHistoria: 'HC-000001', nombre: 'Ana Mena Ríos', episodioActivo: 'EMBARAZO' });
      expect(typeof r[0].edad).toBe('number');
    });
    it('sin texto lista todas', async () => {
      await svc.buscar(undefined);
      expect(prisma.paciente.findMany.mock.calls[0][0].where).toEqual({});
    });
    it('verificarDuplicado informa coincidencia exacta y similares', async () => {
      prisma.paciente.findUnique.mockResolvedValue(existente());
      const r = await svc.verificarDuplicado({ tipoDocumento: 'CEDULA', documento: '1713175071' });
      expect(r.exacto?.numeroHistoria).toBe('HC-000001');
      expect(r.similares).toEqual([]);
    });
  });

  describe('ficha', () => {
    const fila = () => ({ ...existente(), telefono: null, foto: null, consentimientoAt: new Date(), consentimientoVersion: 'v1', consentimientoPor: 'x', antecedentes: { gestas: 1, fum: d(diaIso(-70)) }, episodios: [{ id: 'e1', tipo: 'EMBARAZO', estado: 'ACTIVO', inicio: d(diaIso(-10)), fum: d(diaIso(-70)), metodo: null }] });
    it('enfermería recibe identificación y antecedentes, sin consultas ni citas', async () => {
      prisma.paciente.findUnique.mockResolvedValue(fila());
      const r: any = await svc.ficha('p0', enfermera);
      expect(r.episodioActivo.gestacion.semanas).toBe(10);
      expect(r).not.toHaveProperty('ultimaConsulta');
      expect(prisma.consulta.findFirst).not.toHaveBeenCalled();
    });
    it('la obstetra recibe además episodios, última consulta y próxima cita', async () => {
      prisma.paciente.findUnique.mockResolvedValue(fila());
      prisma.consulta.findFirst.mockResolvedValue({ id: 'c1', fecha: d(diaIso(-3)), motivo: 'Control prenatal' });
      prisma.cita.findFirst.mockResolvedValue({ id: 'ci1', fecha: new Date() });
      const r: any = await svc.ficha('p0', actor);
      expect(r.episodios).toHaveLength(1);
      expect(r.ultimaConsulta.motivo).toBe('Control prenatal');
      expect(r.proximaCita.id).toBe('ci1');
    });
    it('404 si no existe', async () => expect(svc.ficha('x', actor)).rejects.toThrow(NotFoundException));
  });

  describe('corregir', () => {
    const conAntecedentes = () => ({ ...existente(), telefono: null, antecedentes: { pacienteId: 'p0', motivoIngreso: 'PLANIFICACION', gestas: 2, partos: 1, cesareas: 0, abortos: 0, fum: null, grupoSanguineo: null, personales: [], familiares: [], alergias: 'Ninguna', observaciones: '' } });
    beforeEach(() => prisma.paciente.findUnique.mockResolvedValueOnce(conAntecedentes()));
    it('guarda valor anterior, nuevo, motivo y autora de cada campo cambiado', async () => {
      const r = await svc.corregir('p0', { motivo: 'Error de digitación', cambios: { apellidos: 'Mena Ríos de León', antecedentes: { partos: 2 } } }, enfermera);
      expect(r.cambios).toBe(2);
      const filas = prisma.correccion.createMany.mock.calls[0][0].data;
      expect(filas).toEqual(expect.arrayContaining([
        expect.objectContaining({ campo: 'apellidos', anterior: 'Mena Ríos', nuevo: 'Mena Ríos de León', motivo: 'Error de digitación', autorId: enfermera.id }),
        expect.objectContaining({ campo: 'antecedentes.partos', anterior: 1, nuevo: 2 })
      ]));
    });
    it('rechaza una corrección sin cambios reales', async () => {
      await expect(svc.corregir('p0', { motivo: 'Sin cambios', cambios: { nombres: 'Ana' } }, actor)).rejects.toThrow('No hay cambios');
    });
    it('revalida la fórmula obstétrica con el cambio aplicado', async () => {
      await expect(svc.corregir('p0', { motivo: 'Dato mal tomado', cambios: { antecedentes: { partos: 5 } } }, actor)).rejects.toThrow('superar');
    });
    it('no permite tomar el documento de otra paciente', async () => {
      prisma.paciente.findUnique.mockResolvedValueOnce(existente({ id: 'otra' }));
      await expect(svc.corregir('p0', { motivo: 'Cambio de documento', cambios: { documento: '1710034065' } }, actor)).rejects.toThrow('otra paciente');
    });
  });

  describe('historial', () => {
    it('la obstetra ve también las correcciones de consultas; enfermería solo las de identificación', async () => {
      prisma.consulta.findMany.mockResolvedValue([{ id: 'c1' }]);
      prisma.correccion.findMany.mockResolvedValue([]);
      await svc.historial('p0', actor);
      expect(prisma.correccion.findMany.mock.calls[0][0].where.OR).toHaveLength(2);
      await svc.historial('p0', enfermera);
      expect(prisma.correccion.findMany.mock.calls[1][0].where.OR).toHaveLength(1);
    });
  });

  describe('validPhoto', () => {
    it.each([[PNG, true], ['data:image/gif;base64,AAAA', false], [123, false], ['data:image/jpeg;base64,/9j/4AAQ', true], ['x'.repeat(800000), false]])('%#', (v, ok) => expect(validPhoto(v)).toBe(ok));
  });
});
