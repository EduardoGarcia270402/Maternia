import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AuthService, MAX_INTENTOS } from './auth.service';
import { CodigoService } from './codigo.service';
import { ClavesService } from './claves.service';
import { hashPassword } from '../common/password';
import { createHash } from 'node:crypto';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('AuthService', () => {
  let prisma: any, auditoria: any, svc: AuthService, codigos: CodigoService, claves: ClavesService, usuario: any;

  beforeEach(async () => {
    usuario = { id: 'u1', correo: 'ana@maternia.test', nombres: 'Ana', apellidos: 'Paz', rol: 'OBSTETRA', estado: 'ACTIVA', passwordHash: await hashPassword('Clave-Segura-2026'), intentosFallidos: 0, bloqueadaHasta: null };
    prisma = {
      usuario: { findUnique: jest.fn().mockResolvedValue(usuario), update: jest.fn().mockResolvedValue({}) },
      sesionRefresh: { create: jest.fn().mockResolvedValue({}), findUnique: jest.fn(), update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({}) },
      codigoVerificacion: { findFirst: jest.fn(), update: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn().mockResolvedValue([])
    };
    auditoria = { registrar: jest.fn().mockResolvedValue({}) };
    codigos = new CodigoService(); claves = new ClavesService();
    svc = new AuthService(prisma, claves, codigos, auditoria);
  });

  describe('login', () => {
    it('C01 credenciales correctas: devuelve perfil y tokens', async () => {
      const r = await svc.login(' ANA@maternia.test ', 'Clave-Segura-2026');
      expect(r.usuario).toEqual({ id: 'u1', nombre: 'Ana Paz', correo: 'ana@maternia.test', rol: 'OBSTETRA' });
      expect(r.acceso.split('.')).toHaveLength(3);
      expect(r.refresco).toMatch(/^[a-f0-9]{64}$/);
      expect(prisma.sesionRefresh.create.mock.calls[0][0].data.tokenHash).toBe(sha(r.refresco));
      expect(prisma.usuario.findUnique).toHaveBeenCalledWith({ where: { correo: 'ana@maternia.test' } });
    });
    it('C02 contraseña incorrecta: 401 genérico y suma un intento', async () => {
      await expect(svc.login(usuario.correo, 'mala')).rejects.toThrow(UnauthorizedException);
      expect(prisma.usuario.update.mock.calls[0][0].data.intentosFallidos).toBe(1);
    });
    it('C03 correo inexistente: mismo 401 y sin escrituras', async () => {
      prisma.usuario.findUnique.mockResolvedValue(null);
      await expect(svc.login('nadie@maternia.test', 'x')).rejects.toThrow('Correo o contraseña incorrectos');
      expect(prisma.usuario.update).not.toHaveBeenCalled();
    });
    it('C04 el quinto intento fallido bloquea la cuenta y lo audita', async () => {
      usuario.intentosFallidos = MAX_INTENTOS - 1;
      await expect(svc.login(usuario.correo, 'mala')).rejects.toThrow(UnauthorizedException);
      const data = prisma.usuario.update.mock.calls[0][0].data;
      expect(data.bloqueadaHasta).toBeInstanceOf(Date);
      expect(auditoria.registrar).toHaveBeenCalledWith(null, 'BLOQUEO', expect.any(String), 'u1');
    });
    it('C05 cuenta bloqueada: 403 aunque la contraseña sea correcta', async () => {
      usuario.bloqueadaHasta = new Date(Date.now() + 600000);
      await expect(svc.login(usuario.correo, 'Clave-Segura-2026')).rejects.toThrow(ForbiddenException);
    });
    it.each(['PENDIENTE_APROBACION', 'PENDIENTE_ACTIVACION', 'SUSPENDIDA', 'RECHAZADA'])('C06 cuenta %s: 403 con motivo', async estado => {
      usuario.estado = estado;
      await expect(svc.login(usuario.correo, 'Clave-Segura-2026')).rejects.toThrow(ForbiddenException);
    });
    it('C07 un login correcto limpia los intentos previos', async () => {
      usuario.intentosFallidos = 3;
      await svc.login(usuario.correo, 'Clave-Segura-2026');
      expect(prisma.usuario.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { intentosFallidos: 0, bloqueadaHasta: null } });
    });
  });

  describe('refrescar', () => {
    const sesion = (extra = {}) => ({ id: 's1', usuarioId: 'u1', usuario, expiraAt: new Date(Date.now() + 3600000), revocadaAt: null, ...extra });
    it('rota el token: revoca el anterior y emite otro', async () => {
      prisma.sesionRefresh.findUnique.mockResolvedValue(sesion());
      const r = await svc.refrescar('token-viejo');
      expect(prisma.sesionRefresh.update).toHaveBeenCalledWith({ where: { id: 's1' }, data: { revocadaAt: expect.any(Date) } });
      expect(r.refresco).toMatch(/^[a-f0-9]{64}$/);
    });
    it('sin cookie: 401', async () => expect(svc.refrescar(undefined)).rejects.toThrow(UnauthorizedException));
    it('token desconocido: 401', async () => {
      prisma.sesionRefresh.findUnique.mockResolvedValue(null);
      await expect(svc.refrescar('x')).rejects.toThrow(UnauthorizedException);
    });
    it('token reutilizado: cierra todas las sesiones de la usuaria', async () => {
      prisma.sesionRefresh.findUnique.mockResolvedValue(sesion({ revocadaAt: new Date() }));
      await expect(svc.refrescar('x')).rejects.toThrow(UnauthorizedException);
      expect(prisma.sesionRefresh.updateMany).toHaveBeenCalledWith({ where: { usuarioId: 'u1', revocadaAt: null }, data: { revocadaAt: expect.any(Date) } });
    });
    it('sesión vencida o cuenta suspendida: 401', async () => {
      prisma.sesionRefresh.findUnique.mockResolvedValue(sesion({ expiraAt: new Date(Date.now() - 1000) }));
      await expect(svc.refrescar('x')).rejects.toThrow(UnauthorizedException);
      usuario.estado = 'SUSPENDIDA';
      prisma.sesionRefresh.findUnique.mockResolvedValue(sesion());
      await expect(svc.refrescar('x')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('cerrar / me', () => {
    it('cerrar revoca por hash y tolera la ausencia de cookie', async () => {
      await svc.cerrar(undefined); expect(prisma.sesionRefresh.updateMany).not.toHaveBeenCalled();
      await svc.cerrar('abc'); expect(prisma.sesionRefresh.updateMany.mock.calls[0][0].where.tokenHash).toBe(sha('abc'));
    });
    it('me devuelve el perfil de una cuenta activa', async () => expect((await svc.me('u1')).nombre).toBe('Ana Paz'));
    it('me rechaza una cuenta que ya no está activa', async () => {
      usuario.estado = 'SUSPENDIDA';
      await expect(svc.me('u1')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('activar', () => {
    const registro = (codigo: string, extra = {}) => ({ id: 'c1', resumen: codigos.resumir(codigo), expiraAt: new Date(Date.now() + 60000), intentos: 0, ...extra });
    beforeEach(() => { usuario.estado = 'PENDIENTE_ACTIVACION'; });
    it('código correcto: fija la contraseña y activa la cuenta', async () => {
      prisma.codigoVerificacion.findFirst.mockResolvedValue(registro('123456'));
      await expect(svc.activar(usuario.correo, '123456', 'Nueva-Clave-2026')).resolves.toEqual({ ok: true });
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(auditoria.registrar).toHaveBeenCalledWith(expect.anything(), 'ACTIVACION', expect.any(String), 'u1');
    });
    it('contraseña débil: se rechaza antes de gastar un intento del código', async () => {
      await expect(svc.activar(usuario.correo, '123456', 'corta')).rejects.toThrow(BadRequestException);
      expect(prisma.codigoVerificacion.update).not.toHaveBeenCalled();
    });
    it('código incorrecto: suma un intento', async () => {
      prisma.codigoVerificacion.findFirst.mockResolvedValue(registro('123456'));
      await expect(svc.activar(usuario.correo, '000000', 'Nueva-Clave-2026')).rejects.toThrow('no es correcto');
      expect(prisma.codigoVerificacion.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { intentos: { increment: 1 } } });
    });
    it.each([
      ['vencido', { expiraAt: new Date(Date.now() - 1) }],
      ['con cinco intentos', { intentos: 5 }]
    ])('código %s: se rechaza', async (_n, extra) => {
      prisma.codigoVerificacion.findFirst.mockResolvedValue(registro('123456', extra));
      await expect(svc.activar(usuario.correo, '123456', 'Nueva-Clave-2026')).rejects.toThrow('no es válido o venció');
    });
    it('sin código vigente, usuario inexistente o cuenta ya activa: mismo mensaje', async () => {
      prisma.codigoVerificacion.findFirst.mockResolvedValue(null);
      await expect(svc.activar(usuario.correo, '123456', 'Nueva-Clave-2026')).rejects.toThrow('no es válido o venció');
      prisma.usuario.findUnique.mockResolvedValue(null);
      await expect(svc.activar('x@maternia.test', '123456', 'Nueva-Clave-2026')).rejects.toThrow('no es válido o venció');
      usuario.estado = 'ACTIVA'; prisma.usuario.findUnique.mockResolvedValue(usuario);
      await expect(svc.activar(usuario.correo, '123456', 'Nueva-Clave-2026')).rejects.toThrow('no es válido o venció');
    });
  });
});
