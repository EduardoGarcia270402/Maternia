import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ROLES, UsuarioToken } from '@maternia/shared';
import { Roles, UsuarioActual } from '@maternia/shared/nest';
import { PacientesService } from './pacientes.service';
import { CorregirPacienteDto, CrearPacienteDto, VerificarDuplicadoDto } from './dto';
import { uuid } from '../common/uuid';

const O = ROLES.OBSTETRA, N = ROLES.ENFERMERIA;

@Controller('pacientes')
export class PacientesController {
  constructor(private pacientes: PacientesService) {}
  @Get() @Roles(O, N) buscar(@Query('q') q?: string) { return this.pacientes.buscar(q); }
  @Post('verificar-duplicado') @HttpCode(200) @Roles(O, N) verificar(@Body() dto: VerificarDuplicadoDto) { return this.pacientes.verificarDuplicado(dto); }
  @Post() @Roles(O, N) crear(@Body() dto: CrearPacienteDto, @UsuarioActual() u: UsuarioToken) { return this.pacientes.crear(dto, u); }
  @Get(':id') @Roles(O, N) ficha(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.pacientes.ficha(id, u); }
  @Patch(':id') @Roles(O, N) corregir(@Param('id', uuid()) id: string, @Body() dto: CorregirPacienteDto, @UsuarioActual() u: UsuarioToken) { return this.pacientes.corregir(id, dto, u); }
  @Get(':id/historial') @Roles(O, N) historial(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.pacientes.historial(id, u); }
}
