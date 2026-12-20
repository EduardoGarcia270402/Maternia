import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ROLES, UsuarioToken } from '@maternia/shared';
import { Roles, UsuarioActual } from '@maternia/shared/nest';
import { AtencionService } from './atencion.service';
import { CorregirConsultaDto, RegistrarAtencionDto } from './dto';
import { uuid } from '../common/uuid';

@Controller() @Roles(ROLES.OBSTETRA)
export class AtencionController {
  constructor(private atencion: AtencionService) {}
  @Get('pacientes/:id/consultas') listar(@Param('id', uuid()) id: string) { return this.atencion.listar(id); }
  @Get('pacientes/:id/proximo-control') proximo(@Param('id', uuid()) id: string, @Query('episodioId', uuid()) episodioId: string, @Query('fecha') fecha: string) { return this.atencion.proximoControl(id, episodioId, fecha); }
  @Post('pacientes/:id/atenciones') registrar(@Param('id', uuid()) id: string, @Body() dto: RegistrarAtencionDto, @UsuarioActual() u: UsuarioToken) { return this.atencion.registrar(id, dto, u); }
  @Patch('consultas/:id') corregir(@Param('id', uuid()) id: string, @Body() dto: CorregirConsultaDto, @UsuarioActual() u: UsuarioToken) { return this.atencion.corregir(id, dto, u); }
  @Post('recomendaciones/:id/autorizar') @HttpCode(200) autorizar(@Param('id', uuid()) id: string, @UsuarioActual() u: UsuarioToken) { return this.atencion.autorizarRecomendacion(id, u); }
}
