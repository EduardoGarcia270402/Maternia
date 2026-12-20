import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { emailInDomain, esRolClinico, Rol, UsuarioToken, validEcuadorId, validEmail } from '@maternia/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../common/auditoria.service';
import { AuthService } from '../auth/auth.service';
import { CodigoService } from '../auth/codigo.service';
import { MailService } from '../auth/mail.service';
import { CambiarRolDto, EditarCuentaDto, SolicitarAltaDto } from './dto';

export const CODIGO_MINUTOS = 10;
const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s]/g, '').trim().split(/\s+/).filter(Boolean);
const nombreDe = (u: { nombres: string; apellidos: string }) => `${u.nombres} ${u.apellidos}`;

@Injectable()
export class CuentasService {
  constructor(
    private prisma: PrismaService, private auditoria: AuditoriaService, private auth: AuthService,
    private codigos: CodigoService, private mail: MailService
  ) {}

  async listar() {
    const usuarios = await this.prisma.usuario.findMany({
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
      include: { solicitudes: { where: { estado: 'PENDIENTE' }, take: 1 } }
    });
    return usuarios.map(u => ({
      id: u.id, correo: u.correo, cedula: u.cedula, nombres: u.nombres, apellidos: u.apellidos, rol: u.rol, estado: u.estado,
      bloqueada: !!u.bloqueadaHasta && u.bloqueadaHasta > new Date(),
      solicitudPendiente: u.solicitudes[0] ? { tipo: u.solicitudes[0].tipo, rolPropuesto: u.solicitudes[0].rolPropuesto } : null
    }));
  }

  /** Propone correos libres a partir del nombre: variantes legibles primero y, si ya existen, con número al final. */
  async sugerirCorreos(nombres: string, apellidos: string) {
    const dominio = process.env.ALLOWED_EMAIL_DOMAIN || 'maternia.test';
    const n = sinTildes(nombres), a = sinTildes(apellidos);
    if (!n.length || !a.length) return { dominio, opciones: [] as string[] };
    const bases = [...new Set([`${n[0]}.${a[0]}`, `${n[0][0]}.${a[0]}`, ...(a[1] ? [`${n[0]}.${a[0]}${a[1][0]}`] : [])])];
    const candidatos = [...bases, ...Array.from({ length: 9 }, (_, i) => bases.map(b => `${b}${i + 2}`)).flat()].map(c => `${c}@${dominio}`);
    const ocupados = new Set((await this.prisma.usuario.findMany({ where: { correo: { in: candidatos } }, select: { correo: true } })).map(u => u.correo));
    return { dominio, opciones: candidatos.filter(c => !ocupados.has(c)).slice(0, 5) };
  }

  async solicitarAlta(dto: SolicitarAltaDto, actor: UsuarioToken) {
    const dominio = process.env.ALLOWED_EMAIL_DOMAIN || 'maternia.test';
    const correo = dto.correo.toLowerCase();
    if (!validEmail(correo)) throw new BadRequestException('El formato del correo no es válido');
    if (!emailInDomain(correo, dominio)) throw new BadRequestException(`Solo se admiten correos @${dominio}`);
    if (!validEcuadorId(dto.cedula)) throw new BadRequestException('La cédula no es válida: revisa los 10 dígitos, el último es un verificador');
    if (!esRolClinico(dto.rol)) throw new BadRequestException('Los administradores no se crean desde la aplicación');
    const repetido = await this.prisma.usuario.findFirst({ where: { OR: [{ correo }, { cedula: dto.cedula }] } });
    if (repetido) throw new ConflictException(repetido.correo === correo ? 'Ya existe una cuenta con ese correo' : 'Ya existe una cuenta con esa cédula');
    const usuario = await this.prisma.usuario.create({
      data: {
        correo, cedula: dto.cedula, nombres: dto.nombres, apellidos: dto.apellidos, rol: dto.rol,
        solicitudes: { create: { tipo: 'ALTA', rolPropuesto: dto.rol, solicitadaPorId: actor.id, solicitadaPor: actor.nombre } }
      }
    });
    await this.auditoria.registrar(actor, 'SOLICITUD_ALTA', `Solicitó la cuenta de ${nombreDe(usuario)} (${dto.rol})`, usuario.id);
    return { id: usuario.id, estado: usuario.estado };
  }

  private async obtener(id: string) {
    const u = await this.prisma.usuario.findUnique({ where: { id } });
    if (!u) throw new NotFoundException('La cuenta no existe');
    return u;
  }

  async editar(id: string, dto: EditarCuentaDto, actor: UsuarioToken) {
    const u = await this.obtener(id);
    const data = { nombres: dto.nombres ?? u.nombres, apellidos: dto.apellidos ?? u.apellidos };
    await this.prisma.usuario.update({ where: { id }, data });
    await this.auditoria.registrar(actor, 'EDICION', `Actualizó los datos de ${nombreDe(data)}`, id);
    return { ok: true };
  }

  async solicitarCambioRol(id: string, dto: CambiarRolDto, actor: UsuarioToken) {
    const u = await this.obtener(id);
    if (u.id === actor.id) throw new BadRequestException('No puedes cambiar tu propio rol');
    if (u.rol === 'ADMIN_TECNICO') throw new BadRequestException('El rol de administrador técnico no se modifica desde la aplicación');
    if (u.estado !== 'ACTIVA') throw new BadRequestException('Solo se puede cambiar el rol de una cuenta activa');
    if (u.rol === dto.rol) throw new BadRequestException('La cuenta ya tiene ese rol');
    await this.ensureSinPendiente(id);
    await this.prisma.solicitud.create({ data: { usuarioId: id, tipo: 'CAMBIO_ROL', rolPropuesto: dto.rol, solicitadaPorId: actor.id, solicitadaPor: actor.nombre } });
    await this.auditoria.registrar(actor, 'SOLICITUD_ROL', `Solicitó cambiar a ${nombreDe(u)} de ${u.rol} a ${dto.rol}`, id);
    return { ok: true };
  }

  private async ensureSinPendiente(usuarioId: string) {
    if (await this.prisma.solicitud.findFirst({ where: { usuarioId, estado: 'PENDIENTE' } }))
      throw new ConflictException('La cuenta ya tiene una solicitud pendiente de la obstetra');
  }

  async suspender(id: string, actor: UsuarioToken) {
    const u = await this.obtener(id);
    if (u.id === actor.id) throw new BadRequestException('No puedes suspender tu propia cuenta');
    if (u.estado === 'SUSPENDIDA') throw new BadRequestException('La cuenta ya está suspendida');
    if (u.rol === 'OBSTETRA' && u.estado === 'ACTIVA') {
      const otras = await this.prisma.usuario.count({ where: { rol: 'OBSTETRA', estado: 'ACTIVA', id: { not: id } } });
      if (!otras) throw new BadRequestException('No se puede suspender a la única obstetra activa: nadie podría aprobar cuentas');
    }
    await this.prisma.usuario.update({ where: { id }, data: { estado: 'SUSPENDIDA' } });
    await this.prisma.solicitud.updateMany({ where: { usuarioId: id, estado: 'PENDIENTE' }, data: { estado: 'RECHAZADA', motivo: 'Cuenta suspendida', resueltaAt: new Date(), resueltaPor: 'Sistema' } });
    await this.auth.revocarSesiones(id);
    await this.auditoria.registrar(actor, 'SUSPENSION', `Suspendió la cuenta de ${nombreDe(u)}`, id);
    return { ok: true };
  }

  async solicitarReactivacion(id: string, actor: UsuarioToken) {
    const u = await this.obtener(id);
    if (u.estado !== 'SUSPENDIDA' && u.estado !== 'RECHAZADA') throw new BadRequestException('Solo se reactivan cuentas suspendidas o rechazadas');
    await this.ensureSinPendiente(id);
    await this.prisma.solicitud.create({ data: { usuarioId: id, tipo: 'REACTIVACION', solicitadaPorId: actor.id, solicitadaPor: actor.nombre } });
    await this.auditoria.registrar(actor, 'SOLICITUD_REACTIVACION', `Solicitó reactivar la cuenta de ${nombreDe(u)}`, id);
    return { ok: true };
  }

  async reenviarActivacion(id: string, actor: UsuarioToken) {
    const u = await this.obtener(id);
    if (u.estado !== 'PENDIENTE_ACTIVACION') throw new BadRequestException('La cuenta no está pendiente de activación');
    const ultimo = await this.prisma.codigoVerificacion.findFirst({ where: { usuarioId: id }, orderBy: { creadoAt: 'desc' } });
    if (ultimo && Date.now() - ultimo.creadoAt.getTime() < 60_000) throw new BadRequestException('Espera un minuto antes de reenviar el código');
    await this.enviarCodigo(u);
    await this.auditoria.registrar(actor, 'REENVIO_CODIGO', `Reenvió el código de activación a ${nombreDe(u)}`, id);
    return { ok: true };
  }

  async desbloquear(id: string, actor: UsuarioToken) {
    const u = await this.obtener(id);
    await this.prisma.usuario.update({ where: { id }, data: { intentosFallidos: 0, bloqueadaHasta: null } });
    await this.auditoria.registrar(actor, 'DESBLOQUEO', `Desbloqueó la cuenta de ${nombreDe(u)}`, id);
    return { ok: true };
  }

  /** Genera un código de un solo uso, invalida los anteriores y lo envía al correo del propio usuario. */
  async enviarCodigo(u: { id: string; correo: string; nombres: string; apellidos: string }) {
    const codigo = this.codigos.generar();
    await this.prisma.codigoVerificacion.updateMany({ where: { usuarioId: u.id, usadoAt: null }, data: { usadoAt: new Date() } });
    const reg = await this.prisma.codigoVerificacion.create({
      data: { usuarioId: u.id, resumen: this.codigos.resumir(codigo), expiraAt: new Date(Date.now() + CODIGO_MINUTOS * 60000) }
    });
    try { await this.mail.enviarCodigoActivacion(u.correo, nombreDe(u), codigo); }
    catch (e) { await this.prisma.codigoVerificacion.delete({ where: { id: reg.id } }); throw e; }
  }

  /** Aplica la decisión de la obstetra (RN-08, RN-14). */
  async resolver(solicitudId: string, aprobar: boolean, motivo: string | undefined, actor: UsuarioToken) {
    const s = await this.prisma.solicitud.findUnique({ where: { id: solicitudId }, include: { usuario: true } });
    if (!s) throw new NotFoundException('La solicitud no existe');
    if (s.estado !== 'PENDIENTE') throw new ConflictException('La solicitud ya fue resuelta');
    if (s.usuarioId === actor.id) throw new ForbiddenException('No puedes resolver una solicitud sobre tu propia cuenta');
    if (!aprobar && !motivo?.trim()) throw new BadRequestException('Indica el motivo del rechazo');
    const u = s.usuario;
    await this.prisma.solicitud.update({
      where: { id: s.id },
      data: { estado: aprobar ? 'APROBADA' : 'RECHAZADA', resueltaPorId: actor.id, resueltaPor: actor.nombre, resueltaAt: new Date(), motivo: motivo?.trim() || null }
    });
    let correoEnviado: boolean | undefined;
    if (!aprobar) {
      if (s.tipo === 'ALTA') await this.prisma.usuario.update({ where: { id: u.id }, data: { estado: 'RECHAZADA' } });
    } else if (s.tipo === 'ALTA') {
      await this.prisma.usuario.update({ where: { id: u.id }, data: { estado: 'PENDIENTE_ACTIVACION' } });
      try { await this.enviarCodigo(u); correoEnviado = true; } catch { correoEnviado = false; }
    } else if (s.tipo === 'CAMBIO_ROL' && s.rolPropuesto) {
      await this.prisma.usuario.update({ where: { id: u.id }, data: { rol: s.rolPropuesto as Rol } });
      await this.auth.revocarSesiones(u.id);
    } else if (s.tipo === 'REACTIVACION') {
      const tieneClave = !!u.passwordHash;
      await this.prisma.usuario.update({ where: { id: u.id }, data: { estado: tieneClave ? 'ACTIVA' : 'PENDIENTE_ACTIVACION', intentosFallidos: 0, bloqueadaHasta: null } });
      if (!tieneClave) { try { await this.enviarCodigo(u); correoEnviado = true; } catch { correoEnviado = false; } }
    }
    await this.auditoria.registrar(actor, aprobar ? 'APROBACION' : 'RECHAZO', `${aprobar ? 'Aprobó' : 'Rechazó'} la solicitud (${s.tipo}) de ${nombreDe(u)}`, u.id);
    return { ok: true, correoEnviado };
  }

  async solicitudes(estado: string | undefined) {
    const filtro = estado === 'TODAS' ? {} : { estado: (estado as 'PENDIENTE') || 'PENDIENTE' };
    const filas = await this.prisma.solicitud.findMany({ where: filtro, orderBy: { solicitadaAt: 'desc' }, take: 100, include: { usuario: true } });
    return filas.map(s => ({
      id: s.id, tipo: s.tipo, estado: s.estado, rolPropuesto: s.rolPropuesto, solicitadaPor: s.solicitadaPor, solicitadaAt: s.solicitadaAt,
      resueltaPor: s.resueltaPor, resueltaAt: s.resueltaAt, motivo: s.motivo,
      usuario: { id: s.usuario.id, nombre: nombreDe(s.usuario), correo: s.usuario.correo, rol: s.usuario.rol }
    }));
  }
}
