import { ForbiddenException, Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { JWT_AUDIENCE, JWT_ISSUER, passwordProblem } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { verifyPassword, hashPassword } from '../common/password';
import { ClavesService } from './claves.service';
import { CodigoService } from './codigo.service';

export const MAX_INTENTOS = 5;
export const BLOQUEO_MINUTOS = 15;
export const ACCESO_SEGUNDOS = 15 * 60;
export const REFRESCO_HORAS = 8;
export const CODIGO_INTENTOS = 5;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

const MENSAJE_ESTADO: Record<string, string> = {
  PENDIENTE_APROBACION: 'Tu cuenta espera la aprobación de la obstetra.',
  PENDIENTE_ACTIVACION: 'Tu cuenta aún no está activada. Usa el código que llegó a tu correo.',
  SUSPENDIDA: 'Tu cuenta está suspendida. Contacta al administrador.',
  RECHAZADA: 'La solicitud de tu cuenta fue rechazada.'
};

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private claves: ClavesService, private codigos: CodigoService, private auditoria: AuditoriaService) {}

  private firmarAcceso(u: { id: string; nombres: string; apellidos: string; rol: string }) {
    return jwt.sign({ nombre: `${u.nombres} ${u.apellidos}`, rol: u.rol }, this.claves.privada, {
      algorithm: 'RS256', subject: u.id, issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: ACCESO_SEGUNDOS, keyid: this.claves.kid
    });
  }

  private async emitir(u: { id: string; nombres: string; apellidos: string; rol: string }) {
    const refresco = randomBytes(32).toString('hex');
    await this.prisma.sesionRefresh.create({
      data: { usuarioId: u.id, tokenHash: sha256(refresco), expiraAt: new Date(Date.now() + REFRESCO_HORAS * 3600_000) }
    });
    return { acceso: this.firmarAcceso(u), refresco };
  }

  async login(correo: string, contrasena: string) {
    const u = await this.prisma.usuario.findUnique({ where: { correo: correo.trim().toLowerCase() } });
    if (u?.bloqueadaHasta && u.bloqueadaHasta > new Date()) {
      const min = Math.ceil((u.bloqueadaHasta.getTime() - Date.now()) / 60000);
      throw new ForbiddenException(`La cuenta está bloqueada por intentos fallidos. Intenta de nuevo en ${min} minuto(s).`);
    }
    const ok = await verifyPassword(contrasena, u?.passwordHash);
    if (!u || !ok) {
      if (u) {
        const intentos = u.intentosFallidos + 1;
        const bloquear = intentos >= MAX_INTENTOS;
        await this.prisma.usuario.update({
          where: { id: u.id },
          data: { intentosFallidos: bloquear ? 0 : intentos, bloqueadaHasta: bloquear ? new Date(Date.now() + BLOQUEO_MINUTOS * 60000) : undefined }
        });
        if (bloquear) await this.auditoria.registrar(null, 'BLOQUEO', `Cuenta de ${u.correo} bloqueada ${BLOQUEO_MINUTOS} minutos por intentos fallidos`, u.id);
      }
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    if (u.estado !== 'ACTIVA') throw new ForbiddenException(MENSAJE_ESTADO[u.estado] ?? 'La cuenta no está disponible.');
    if (u.intentosFallidos) await this.prisma.usuario.update({ where: { id: u.id }, data: { intentosFallidos: 0, bloqueadaHasta: null } });
    const tokens = await this.emitir(u);
    await this.auditoria.registrar({ id: u.id, nombre: `${u.nombres} ${u.apellidos}` }, 'LOGIN', 'Inició sesión', u.id);
    return { usuario: this.perfil(u), ...tokens };
  }

  perfil(u: { id: string; nombres: string; apellidos: string; rol: string; correo: string }) {
    return { id: u.id, nombre: `${u.nombres} ${u.apellidos}`, correo: u.correo, rol: u.rol };
  }

  async refrescar(token: string | undefined) {
    if (!token) throw new UnauthorizedException('Inicia sesión para continuar');
    const sesion = await this.prisma.sesionRefresh.findUnique({ where: { tokenHash: sha256(token) }, include: { usuario: true } });
    if (!sesion) throw new UnauthorizedException('Inicia sesión para continuar');
    if (sesion.revocadaAt) {
      // Reutilización de un token ya rotado: se asume robo y se cierran todas las sesiones.
      await this.prisma.sesionRefresh.updateMany({ where: { usuarioId: sesion.usuarioId, revocadaAt: null }, data: { revocadaAt: new Date() } });
      throw new UnauthorizedException('Inicia sesión para continuar');
    }
    if (sesion.expiraAt < new Date() || sesion.usuario.estado !== 'ACTIVA') throw new UnauthorizedException('Inicia sesión para continuar');
    await this.prisma.sesionRefresh.update({ where: { id: sesion.id }, data: { revocadaAt: new Date() } });
    return { usuario: this.perfil(sesion.usuario), ...(await this.emitir(sesion.usuario)) };
  }

  async cerrar(token: string | undefined) {
    if (token) await this.prisma.sesionRefresh.updateMany({ where: { tokenHash: sha256(token), revocadaAt: null }, data: { revocadaAt: new Date() } });
  }

  async revocarSesiones(usuarioId: string) {
    await this.prisma.sesionRefresh.updateMany({ where: { usuarioId, revocadaAt: null }, data: { revocadaAt: new Date() } });
  }

  async me(id: string) {
    const u = await this.prisma.usuario.findUnique({ where: { id } });
    if (!u || u.estado !== 'ACTIVA') throw new UnauthorizedException('Inicia sesión para continuar');
    return this.perfil(u);
  }

  async activar(correo: string, codigo: string, contrasena: string) {
    const problema = passwordProblem(contrasena);
    if (problema) throw new BadRequestException(problema);
    const invalido = new BadRequestException('El código no es válido o venció. Pide al administrador que lo reenvíe.');
    const u = await this.prisma.usuario.findUnique({ where: { correo: correo.trim().toLowerCase() } });
    if (!u || u.estado !== 'PENDIENTE_ACTIVACION') throw invalido;
    const reg = await this.prisma.codigoVerificacion.findFirst({ where: { usuarioId: u.id, usadoAt: null }, orderBy: { creadoAt: 'desc' } });
    if (!reg || reg.expiraAt < new Date() || reg.intentos >= CODIGO_INTENTOS) throw invalido;
    if (!this.codigos.validar(codigo, reg.resumen)) {
      await this.prisma.codigoVerificacion.update({ where: { id: reg.id }, data: { intentos: { increment: 1 } } });
      throw new BadRequestException('El código no es correcto');
    }
    const passwordHash = await hashPassword(contrasena);
    await this.prisma.$transaction([
      this.prisma.usuario.update({ where: { id: u.id }, data: { passwordHash, estado: 'ACTIVA', intentosFallidos: 0, bloqueadaHasta: null } }),
      this.prisma.codigoVerificacion.update({ where: { id: reg.id }, data: { usadoAt: new Date() } })
    ]);
    await this.auditoria.registrar({ id: u.id, nombre: `${u.nombres} ${u.apellidos}` }, 'ACTIVACION', 'Activó su cuenta', u.id);
    return { ok: true };
  }
}
