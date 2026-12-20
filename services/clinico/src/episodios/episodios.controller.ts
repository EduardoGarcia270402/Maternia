import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ROLES, UsuarioToken } from '@maternia/shared';
import { Roles, UsuarioActual } from '@maternia/shared/nest';
import { EpisodiosService } from './episodios.service';
import { AbrirEpisodioDto, CerrarEpisodioDto } from './dto';
import { uuid } from '../common/uuid';

@Controller() @Roles(ROLES.OBSTETRA)
export class EpisodiosController {
  constructor(private episodios: EpisodiosService) {}
  @Post('pacientes/:id/episodios') abrir(@Param('id', uuid()) id: string, @Body() dto: AbrirEpisodioDto, @UsuarioActual() u: UsuarioToken) { return this.episodios.abrir(id, dto, u); }
  @Post('episodios/:id/cerrar') @HttpCode(200) cerrar(@Param('id', uuid()) id: string, @Body() dto: CerrarEpisodioDto, @UsuarioActual() u: UsuarioToken) { return this.episodios.cerrar(id, dto, u); }
}
