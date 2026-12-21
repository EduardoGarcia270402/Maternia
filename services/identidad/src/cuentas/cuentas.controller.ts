import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ROLES, UsuarioToken } from '@maternia/shared';
import { Roles, UsuarioActual } from '@maternia/shared/nest';
import { CuentasService } from './cuentas.service';
import { AuditoriaService } from '../common/auditoria.service';
import { CambiarRolDto, EditarCuentaDto, ResolverDto, SolicitarAltaDto } from './dto';

const uuid = () => new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Selecciona un registro válido') });

@Controller('cuentas') @Roles(ROLES.ADMIN_TECNICO)
export class CuentasController {
  constructor(private cuentas: CuentasService) {}
  @Get() listar() { return this.cuentas.listar(); }
  @Get('sugerir-correos') sugerir(@Query('nombres') nombres = '', @Query('apellidos') apellidos = '') { return this.cuentas.sugerirCorreos(String(nombres).slice(0, 80), String(apellidos).slice(0, 80)); }
  @Post('solicitudes') solicitar(@Body() dto: SolicitarAltaDto, @UsuarioActual() u: UsuarioToken) { return this.cuentas.solicitarAlta(dto, u); }
  @Patch(':id') editar(@Param('id', uuid()) id: string, @Body() dto: EditarCuentaDto, @UsuarioActual() u: UsuarioToken) { return this.cuentas.editar(id, dto, u); }
  @Post(':id/rol') @HttpCode(200) rol(@Param('id', uuid()) id: string, @Body() dto: CambiarRolDto, @UsuarioActual() u: UsuarioToken) { return this.cuentas.solicitarCambioRol(id, dto, u); }
  @Post(':id/suspender') @HttpCode(200) suspender(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.cuentas.suspender(id, u); }
  @Post(':id/reactivacion') @HttpCode(200) reactivar(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.cuentas.solicitarReactivacion(id, u); }
  @Post(':id/reenviar-activacion') @HttpCode(200) reenviar(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.cuentas.reenviarActivacion(id, u); }
  @Post(':id/desbloquear') @HttpCode(200) desbloquear(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.cuentas.desbloquear(id, u); }
}

@Controller('solicitudes') @Roles(ROLES.OBSTETRA)
export class SolicitudesController {
  constructor(private cuentas: CuentasService) {}
  @Get() listar(@Query('estado') estado?: string) { return this.cuentas.solicitudes(estado); }
  @Post(':id/resolver') @HttpCode(200)
  resolver(@Param('id', uuid()) id: string, @Body() dto: ResolverDto, @UsuarioActual() u: UsuarioToken) { return this.cuentas.resolver(id, dto.aprobar, dto.motivo, u); }
}

@Controller('auditoria') @Roles(ROLES.ADMIN_TECNICO)
export class AuditoriaController {
  constructor(private auditoria: AuditoriaService) {}
  @Get() async listar() {
    const filas = await this.auditoria.listar();
    return filas.map(f => ({ id: f.id, servicio: 'identidad', actor: f.actorNombre, accion: f.accion, resumen: f.resumen, fecha: f.creadoAt }));
  }
}
