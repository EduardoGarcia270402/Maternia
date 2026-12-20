import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ROLES, UsuarioToken } from '@maternia/shared';
import { Roles, UsuarioActual } from '@maternia/shared/nest';
import { SeguimientoService } from './seguimiento.service';
import { CitaSueltaDto, FechaHoraDto, MotivoDto, ReprogramarDto } from './dto';
import { uuid } from '../common/uuid';

const O = ROLES.OBSTETRA, N = ROLES.ENFERMERIA;

@Controller()
export class SeguimientoController {
  constructor(private seguimiento: SeguimientoService) {}
  @Get('inicio') @Roles(O, N) inicio(@UsuarioActual() u: UsuarioToken) { return this.seguimiento.inicio(u); }
  @Get('seguimiento') @Roles(O) bandeja() { return this.seguimiento.bandeja(); }
  @Get('pacientes/:id/seguimiento') @Roles(O) deLaPaciente(@Param('id', uuid()) id: string) { return this.seguimiento.deLaPaciente(id); }
  @Post('seguimiento/:id/cita') @Roles(O) agendar(@Param('id', uuid()) id: string, @Body() dto: FechaHoraDto, @UsuarioActual() u: UsuarioToken) { return this.seguimiento.agendar(id, dto.fechaHora, u); }
  @Get('citas') @Roles(O, N) citas(@Query('desde') desde?: string, @Query('hasta') hasta?: string) { return this.seguimiento.citas(desde, hasta); }
  @Post('citas') @Roles(O) crear(@Body() dto: CitaSueltaDto, @UsuarioActual() u: UsuarioToken) { return this.seguimiento.crearSuelta(dto.pacienteId, dto.fechaHora, u); }
  @Post('citas/:id/reprogramar') @HttpCode(200) @Roles(O) reprogramar(@Param('id', uuid()) id: string, @Body() dto: ReprogramarDto, @UsuarioActual() u: UsuarioToken) { return this.seguimiento.reprogramar(id, dto.fechaHora, dto.motivo, u); }
  @Post('citas/:id/anular') @HttpCode(200) @Roles(O) anular(@Param('id', uuid()) id: string, @Body() dto: MotivoDto, @UsuarioActual() u: UsuarioToken) { return this.seguimiento.anular(id, dto.motivo, u); }
  @Post('citas/:id/no-asistio') @HttpCode(200) @Roles(O) noAsistio(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.seguimiento.noAsistio(id, u); }
}
