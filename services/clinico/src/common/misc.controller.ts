import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { ROLES } from '@maternia/shared';
import { Publico, Roles } from '@maternia/shared/nest';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { AuditoriaService } from './auditoria.service';
import { CatalogosService } from './catalogos.service';

export class NuevoElementoDto {
  @IsIn(['ANTECEDENTE_PERSONAL', 'ANTECEDENTE_FAMILIAR', 'METODO_PLANIFICACION', 'MOTIVO_CONSULTA'], { message: 'Elige la lista a la que se agrega' }) tipo!: 'ANTECEDENTE_PERSONAL' | 'ANTECEDENTE_FAMILIAR' | 'METODO_PLANIFICACION' | 'MOTIVO_CONSULTA';
  @IsString({ message: 'Escribe el nombre' }) @MinLength(3, { message: 'El nombre es demasiado corto' }) @MaxLength(80) etiqueta!: string;
}

@Controller()
export class MiscController {
  constructor(private catalogos: CatalogosService, private auditoria: AuditoriaService) {}
  @Publico() @Get('health') health() { return { ok: true, servicio: 'clinico' }; }
  @Roles(ROLES.OBSTETRA, ROLES.ENFERMERIA) @Get('catalogos') catalogosTodos() { return this.catalogos.todos(); }
  @Roles(ROLES.OBSTETRA) @Post('catalogos') async agregar(@Body() dto: NuevoElementoDto) {
    if (!dto.etiqueta.trim()) throw new BadRequestException('Escribe el nombre');
    return this.catalogos.agregar(dto.tipo, dto.etiqueta.trim());
  }
  @Roles(ROLES.ADMIN_TECNICO) @Get('auditoria') bitacora() { return this.auditoria.listar(); }
}
