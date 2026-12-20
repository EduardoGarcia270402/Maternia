import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { IsIn, IsISO8601, IsString, IsUUID, MaxLength } from 'class-validator';
import { ProgramarMensaje, PROPOSITOS, Proposito, ROLES, UsuarioToken } from '@maternia/shared';
import { Interno, Publico, Roles, UsuarioActual } from '@maternia/shared/nest';
import { AuditoriaService } from './common/auditoria.service';
import { uuid } from './common/uuid';
import { ContactosService } from './contactos/contactos.service';
import { MensajesService } from './mensajes/mensajes.service';
import { TelegramAdapter } from './telegram/telegram.adapter';

const O = ROLES.OBSTETRA, N = ROLES.ENFERMERIA, A = ROLES.ADMIN_TECNICO;

class VinculacionDto { @IsUUID('all', { message: 'Selecciona la paciente' }) pacienteId!: string; }
class RevocarDto { @IsIn([...PROPOSITOS], { message: 'Propósito inválido' }) proposito!: Proposito; }
class CancelarDto { @IsString() @MaxLength(200) clave!: string; @IsString() @MaxLength(200) motivo!: string; }
class ProgramarDto implements ProgramarMensaje {
  @IsString() @MaxLength(200) clave!: string;
  @IsUUID('all') pacienteId!: string;
  @IsIn([...PROPOSITOS]) proposito!: Proposito;
  @IsString() @MaxLength(1000) texto!: string;
  @IsISO8601({ strict: true }) programarPara!: string;
}

@Controller()
export class ComunicacionesController {
  constructor(private contactos: ContactosService, private mensajes: MensajesService, private telegram: TelegramAdapter, private auditoria: AuditoriaService) {}

  @Publico() @Get('health') health() { return { ok: true, servicio: 'comunicaciones' }; }
  @Roles(O, N, A) @Get('bot/estado') bot() { return this.telegram.estado(); }

  @Roles(O, N) @Post('vinculaciones') crearEnlace(@Body() dto: VinculacionDto, @UsuarioActual() u: UsuarioToken) { return this.contactos.crearEnlace(dto.pacienteId, u); }
  @Roles(O, N) @Post('vinculaciones/:token/cancelar') @HttpCode(200) cancelarEnlace(@Param('token') token: string, @UsuarioActual() u: UsuarioToken) {
    if (!/^[A-Za-z0-9_-]{10,60}$/.test(token)) throw new BadRequestException('Enlace inválido');
    return this.contactos.cancelarEnlace(token, u);
  }
  @Roles(O, N) @Get('pacientes/:id/comunicacion') estado(@Param('id', uuid()) id: string) { return this.contactos.estado(id); }
  @Roles(O, N) @Post('pacientes/:id/consentimientos/revocar') @HttpCode(200) revocar(@Param('id', uuid()) id: string, @Body() dto: RevocarDto, @UsuarioActual() u: UsuarioToken) { return this.contactos.revocarConsentimiento(id, dto.proposito, u); }
  @Roles(O, N) @Post('pacientes/:id/contacto/desvincular') @HttpCode(200) desvincular(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.contactos.desvincular(id, u); }

  @Roles(O) @Get('pacientes/:id/mensajes') deLaPaciente(@Param('id', uuid()) id: string) { return this.mensajes.deLaPaciente(id); }
  @Roles(O) @Get('mensajes/atencion') atencion() { return this.mensajes.requierenAtencion(); }
  @Roles(O) @Post('mensajes/:id/reintentar') @HttpCode(200) reintentar(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.mensajes.reintentar(id, u); }

  @Interno() @Post('interno/mensajes') @HttpCode(200) programar(@Body() dto: ProgramarDto) { return this.mensajes.programar(dto); }
  @Interno() @Post('interno/mensajes/cancelar') @HttpCode(200) cancelar(@Body() dto: CancelarDto) { return this.mensajes.cancelar(dto); }

  @Roles(A) @Get('auditoria') bitacora() { return this.auditoria.listar(); }
}
