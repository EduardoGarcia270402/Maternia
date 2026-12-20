import { ConflictException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { CuentasService } from './cuentas.service';
import { CodigoService } from '../auth/codigo.service';

const admin = { id: 'a1', nombre: 'Admin Técnico', rol: 'ADMIN_TECNICO' as const };
const obstetra = { id: 'o1', nombre: 'Obstetra Uno', rol: 'OBSTETRA' as const };
const CEDULA = '1713175071';

describe('CuentasService', () => {
  let prisma: any, auditoria: any, auth: any, mail: any, svc: CuentasService;
  const base = (extra = {}) => ({ id: 'u9', correo: 'luz@maternia.test', nombres: 'Luz', apellidos: 'Mora', rol: 'ENFERMERIA', estado: 'ACTIVA', passwordHash: 'h', ...extra });

  beforeEach(() => {
    prisma = {
      usuario: { findMany: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn().mockResolvedValue(base()), create: jest.fn().mockResolvedValue(base({ estado: 'PENDIENTE_APROBACION' })), update: jest.fn().mockResolvedValue({}), count: jest.fn().mockResolvedValue(1) },
      solicitud: { create: jest.fn().mockResolvedValue({}), findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]), update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({}) },
      codigoVerificacion: { findFirst: jest.fn().mockResolvedValue(null), updateMany: jest.fn().mockResolvedValue({}), create: jest.fn().mockResolvedValue({ id: 'c1' }), delete: jest.fn().mockResolvedValue({}) }
    };
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    auth = { revocarSesiones: jest.fn().mockResolvedValue(undefined) };
    mail = { enviarCodigoActivacion: jest.fn().mockResolvedValue(undefined) };
    svc = new CuentasService(prisma, auditoria, auth, new CodigoService(), mail);
  });

  describe('sugerirCorreos', () => {
    it('C00 propone variantes legibles sin tildes y descarta las que ya existen, añadiendo número', async () => {
      prisma.usuario.findMany.mockResolvedValue([{ correo: 'maria.perez@maternia.test' }]);
      const r = await svc.sugerirCorreos('María José', 'Pérez Núñez');
      expect(r.dominio).toBe('maternia.test');
      expect(r.opciones).not.toContain('maria.perez@maternia.test');
      expect(r.opciones).toEqual(['m.perez@maternia.test', 'maria.perezn@maternia.test', 'maria.perez2@maternia.test', 'm.perez2@maternia.test', 'maria.perezn2@maternia.test']);
      expect(prisma.usuario.findMany.mock.calls[0][0].where.correo.in).toContain('maria.perez@maternia.test');
    });
    it('C00b sin nombre o sin apellido no propone nada ni consulta la base', async () => {
      expect((await svc.sugerirCorreos('Luz', '  ')).opciones).toEqual([]);
      expect((await svc.sugerirCorreos('1234', 'Mora')).opciones).toEqual([]);
      expect(prisma.usuario.findMany).not.toHaveBeenCalled();
    });
  });

  describe('solicitarAlta', () => {
    const dto = { correo: 'Luz@Maternia.test', cedula: CEDULA, nombres: 'Luz', apellidos: 'Mora', rol: 'ENFERMERIA' as const };
    it('C01 crea la cuenta pendiente de aprobación con su solicitud', async () => {
      await svc.solicitarAlta(dto, admin);
      const data = prisma.usuario.create.mock.calls[0][0].data;
      expect(data.correo).toBe('luz@maternia.test');
      expect(data.solicitudes.create).toMatchObject({ tipo: 'ALTA', rolPropuesto: 'ENFERMERIA', solicitadaPorId: 'a1' });
      expect(auditoria.registrar).toHaveBeenCalled();
    });
    it('C02 rechaza un correo fuera del dominio institucional', async () => {
      await expect(svc.solicitarAlta({ ...dto, correo: 'luz@gmail.com' }, admin)).rejects.toThrow('@maternia.test');
    });
    it('C03 rechaza un correo con formato inválido', async () => {
      await expect(svc.solicitarAlta({ ...dto, correo: 'sin-arroba' }, admin)).rejects.toThrow('formato del correo');
    });
    it('C04 rechaza una cédula inválida', async () => {
      await expect(svc.solicitarAlta({ ...dto, cedula: '1234567890' }, admin)).rejects.toThrow('cédula no es válida');
    });
    it('C05 no permite crear administradores', async () => {
      await expect(svc.solicitarAlta({ ...dto, rol: 'ADMIN_TECNICO' as any }, admin)).rejects.toThrow('no se crean desde la aplicación');
      expect(prisma.usuario.create).not.toHaveBeenCalled();
    });
    it.each([['correo', 'luz@maternia.test'], ['cédula', 'otro@maternia.test']])('C06 rechaza un duplicado por %s', async (_n, correo) => {
      prisma.usuario.findFirst.mockResolvedValue(base({ correo }));
      await expect(svc.solicitarAlta(dto, admin)).rejects.toThrow(ConflictException);
    });
  });

  describe('cambio de rol y suspensión', () => {
    it('solicita el cambio de rol sin aplicarlo todavía', async () => {
      await svc.solicitarCambioRol('u9', { rol: 'OBSTETRA' }, admin);
      expect(prisma.solicitud.create.mock.calls[0][0].data).toMatchObject({ tipo: 'CAMBIO_ROL', rolPropuesto: 'OBSTETRA' });
      expect(prisma.usuario.update).not.toHaveBeenCalled();
    });
    it('no permite cambiar el propio rol', async () => {
      prisma.usuario.findUnique.mockResolvedValue(base({ id: 'a1' }));
      await expect(svc.solicitarCambioRol('a1', { rol: 'OBSTETRA' }, admin)).rejects.toThrow('propio rol');
    });
    it('no modifica el rol de un administrador', async () => {
      prisma.usuario.findUnique.mockResolvedValue(base({ rol: 'ADMIN_TECNICO' }));
      await expect(svc.solicitarCambioRol('u9', { rol: 'OBSTETRA' }, admin)).rejects.toThrow('administrador técnico');
    });
    it('rechaza el mismo rol, cuentas inactivas y solicitudes duplicadas', async () => {
      await expect(svc.solicitarCambioRol('u9', { rol: 'ENFERMERIA' }, admin)).rejects.toThrow('ya tiene ese rol');
      prisma.usuario.findUnique.mockResolvedValue(base({ estado: 'SUSPENDIDA' }));
      await expect(svc.solicitarCambioRol('u9', { rol: 'OBSTETRA' }, admin)).rejects.toThrow('cuenta activa');
      prisma.usuario.findUnique.mockResolvedValue(base()); prisma.solicitud.findFirst.mockResolvedValue({ id: 's' });
      await expect(svc.solicitarCambioRol('u9', { rol: 'OBSTETRA' }, admin)).rejects.toThrow(ConflictException);
    });
    it('suspende, revoca sesiones y rechaza solicitudes pendientes', async () => {
      await svc.suspender('u9', admin);
      expect(prisma.usuario.update).toHaveBeenCalledWith({ where: { id: 'u9' }, data: { estado: 'SUSPENDIDA' } });
      expect(auth.revocarSesiones).toHaveBeenCalledWith('u9');
      expect(prisma.solicitud.updateMany).toHaveBeenCalled();
    });
    it('no deja suspenderse a sí mismo ni a la única obstetra activa', async () => {
      prisma.usuario.findUnique.mockResolvedValue(base({ id: 'a1' }));
      await expect(svc.suspender('a1', admin)).rejects.toThrow('propia cuenta');
      prisma.usuario.findUnique.mockResolvedValue(base({ rol: 'OBSTETRA' })); prisma.usuario.count.mockResolvedValue(0);
      await expect(svc.suspender('u9', admin)).rejects.toThrow('única obstetra');
    });
    it('rechaza suspender una cuenta ya suspendida y una cuenta inexistente', async () => {
      prisma.usuario.findUnique.mockResolvedValue(base({ estado: 'SUSPENDIDA' }));
      await expect(svc.suspender('u9', admin)).rejects.toThrow('ya está suspendida');
      prisma.usuario.findUnique.mockResolvedValue(null);
      await expect(svc.suspender('u9', admin)).rejects.toThrow(NotFoundException);
    });
    it('la reactivación solo aplica a cuentas suspendidas o rechazadas', async () => {
      await expect(svc.solicitarReactivacion('u9', admin)).rejects.toThrow('suspendidas o rechazadas');
      prisma.usuario.findUnique.mockResolvedValue(base({ estado: 'SUSPENDIDA' }));
      await svc.solicitarReactivacion('u9', admin);
      expect(prisma.solicitud.create.mock.calls[0][0].data.tipo).toBe('REACTIVACION');
    });
    it('edita nombres y desbloquea', async () => {
      await svc.editar('u9', { nombres: 'Luz María' }, admin);
      expect(prisma.usuario.update.mock.calls[0][0].data).toEqual({ nombres: 'Luz María', apellidos: 'Mora' });
      await svc.desbloquear('u9', admin);
      expect(prisma.usuario.update.mock.calls[1][0].data).toEqual({ intentosFallidos: 0, bloqueadaHasta: null });
    });
  });

  describe('reenvío de activación', () => {
    it('solo para cuentas pendientes de activación y con espera de un minuto', async () => {
      await expect(svc.reenviarActivacion('u9', admin)).rejects.toThrow('no está pendiente');
      prisma.usuario.findUnique.mockResolvedValue(base({ estado: 'PENDIENTE_ACTIVACION' }));
      prisma.codigoVerificacion.findFirst.mockResolvedValue({ creadoAt: new Date() });
      await expect(svc.reenviarActivacion('u9', admin)).rejects.toThrow('Espera un minuto');
      prisma.codigoVerificacion.findFirst.mockResolvedValue({ creadoAt: new Date(Date.now() - 120000) });
      await svc.reenviarActivacion('u9', admin);
      expect(mail.enviarCodigoActivacion).toHaveBeenCalledWith('luz@maternia.test', 'Luz Mora', expect.stringMatching(/^\d{6}$/));
    });
    it('si el correo falla, elimina el código guardado', async () => {
      prisma.usuario.findUnique.mockResolvedValue(base({ estado: 'PENDIENTE_ACTIVACION' }));
      mail.enviarCodigoActivacion.mockRejectedValue(new ServiceUnavailableException('x'));
      await expect(svc.reenviarActivacion('u9', admin)).rejects.toThrow(ServiceUnavailableException);
      expect(prisma.codigoVerificacion.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
    });
  });

  describe('resolver (aprobación de la obstetra)', () => {
    const sol = (extra = {}) => ({ id: 's1', usuarioId: 'u9', tipo: 'ALTA', estado: 'PENDIENTE', rolPropuesto: 'ENFERMERIA', usuario: base({ estado: 'PENDIENTE_APROBACION', passwordHash: null }), ...extra });
    it('aprobar un alta pasa a pendiente de activación y envía el código al correo del usuario', async () => {
      prisma.solicitud.findUnique.mockResolvedValue(sol());
      const r = await svc.resolver('s1', true, undefined, obstetra);
      expect(prisma.usuario.update).toHaveBeenCalledWith({ where: { id: 'u9' }, data: { estado: 'PENDIENTE_ACTIVACION' } });
      expect(mail.enviarCodigoActivacion).toHaveBeenCalledWith('luz@maternia.test', 'Luz Mora', expect.any(String));
      expect(r.correoEnviado).toBe(true);
    });
    it('si el correo falla, la aprobación se conserva y se avisa', async () => {
      prisma.solicitud.findUnique.mockResolvedValue(sol());
      mail.enviarCodigoActivacion.mockRejectedValue(new Error('smtp'));
      expect((await svc.resolver('s1', true, undefined, obstetra)).correoEnviado).toBe(false);
    });
    it('rechazar exige motivo y marca la cuenta como rechazada', async () => {
      prisma.solicitud.findUnique.mockResolvedValue(sol());
      await expect(svc.resolver('s1', false, '  ', obstetra)).rejects.toThrow('motivo del rechazo');
      await svc.resolver('s1', false, 'Cédula no coincide', obstetra);
      expect(prisma.usuario.update).toHaveBeenCalledWith({ where: { id: 'u9' }, data: { estado: 'RECHAZADA' } });
    });
    it('el cambio de rol aprobado se aplica y cierra las sesiones', async () => {
      prisma.solicitud.findUnique.mockResolvedValue(sol({ tipo: 'CAMBIO_ROL', rolPropuesto: 'OBSTETRA', usuario: base() }));
      await svc.resolver('s1', true, undefined, obstetra);
      expect(prisma.usuario.update).toHaveBeenCalledWith({ where: { id: 'u9' }, data: { rol: 'OBSTETRA' } });
      expect(auth.revocarSesiones).toHaveBeenCalledWith('u9');
    });
    it('la reactivación vuelve a ACTIVA si ya había contraseña, y pide código si no', async () => {
      prisma.solicitud.findUnique.mockResolvedValue(sol({ tipo: 'REACTIVACION', usuario: base({ estado: 'SUSPENDIDA' }) }));
      await svc.resolver('s1', true, undefined, obstetra);
      expect(prisma.usuario.update.mock.calls[0][0].data.estado).toBe('ACTIVA');
      prisma.solicitud.findUnique.mockResolvedValue(sol({ tipo: 'REACTIVACION', usuario: base({ estado: 'RECHAZADA', passwordHash: null }) }));
      const r = await svc.resolver('s1', true, undefined, obstetra);
      expect(r.correoEnviado).toBe(true);
    });
    it('no resuelve solicitudes propias, ajenas a su estado o inexistentes', async () => {
      prisma.solicitud.findUnique.mockResolvedValue(sol({ usuarioId: 'o1' }));
      await expect(svc.resolver('s1', true, undefined, obstetra)).rejects.toThrow(ForbiddenException);
      prisma.solicitud.findUnique.mockResolvedValue(sol({ estado: 'APROBADA' }));
      await expect(svc.resolver('s1', true, undefined, obstetra)).rejects.toThrow(ConflictException);
      prisma.solicitud.findUnique.mockResolvedValue(null);
      await expect(svc.resolver('s1', true, undefined, obstetra)).rejects.toThrow(NotFoundException);
    });
  });

  describe('listados', () => {
    it('listar resume el estado de bloqueo y la solicitud pendiente', async () => {
      prisma.usuario.findMany.mockResolvedValue([base({ bloqueadaHasta: new Date(Date.now() + 1e6), cedula: CEDULA, solicitudes: [{ tipo: 'CAMBIO_ROL', rolPropuesto: 'OBSTETRA' }] })]);
      const [fila] = await svc.listar();
      expect(fila).toMatchObject({ bloqueada: true, solicitudPendiente: { tipo: 'CAMBIO_ROL', rolPropuesto: 'OBSTETRA' } });
      expect(fila).not.toHaveProperty('passwordHash');
    });
    it('solicitudes filtra por estado y presenta nombre del usuario', async () => {
      prisma.solicitud.findMany.mockResolvedValue([{ id: 's1', tipo: 'ALTA', estado: 'PENDIENTE', usuario: base() }]);
      const filas = await svc.solicitudes(undefined);
      expect(prisma.solicitud.findMany.mock.calls[0][0].where).toEqual({ estado: 'PENDIENTE' });
      expect(filas[0].usuario.nombre).toBe('Luz Mora');
      await svc.solicitudes('TODAS');
      expect(prisma.solicitud.findMany.mock.calls[1][0].where).toEqual({});
    });
  });
});
