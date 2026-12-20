import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ROLES, UsuarioToken } from '@maternia/shared';
import { Roles, UsuarioActual } from '@maternia/shared/nest';
import { ReglasService } from './reglas.service';
import { CrearReglaDto, ReglaDto } from './dto';

@Controller('reglas') @Roles(ROLES.OBSTETRA)
export class ReglasController {
  constructor(private reglas: ReglasService) {}
  @Get() listar() { return this.reglas.listar(); }
  @Post('simular') @HttpCode(200) simular(@Body() dto: ReglaDto) { return this.reglas.simular(dto); }
  @Post() crear(@Body() dto: CrearReglaDto, @UsuarioActual() u: UsuarioToken) { return this.reglas.crear(dto, u); }
}
