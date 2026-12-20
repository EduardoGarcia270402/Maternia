import { Module } from '@nestjs/common';
import { AutenticacionModule } from '@maternia/shared/nest';
import { PrismaModule } from './prisma/prisma.module';
import { CommonModule } from './common/common.module';
import { MiscController } from './common/misc.controller';
import { PacientesController } from './pacientes/pacientes.controller';
import { PacientesService } from './pacientes/pacientes.service';
import { EpisodiosController } from './episodios/episodios.controller';
import { EpisodiosService } from './episodios/episodios.service';
import { AtencionController } from './atencion/atencion.controller';
import { AtencionService } from './atencion/atencion.service';
import { ReglasController } from './reglas/reglas.controller';
import { ReglasService } from './reglas/reglas.service';
import { SeguimientoController } from './seguimiento/seguimiento.controller';
import { SeguimientoService } from './seguimiento/seguimiento.service';

@Module({
  imports: [PrismaModule, AutenticacionModule, CommonModule],
  controllers: [MiscController, PacientesController, EpisodiosController, AtencionController, ReglasController, SeguimientoController],
  providers: [PacientesService, EpisodiosService, AtencionService, ReglasService, SeguimientoService]
})
export class AppModule {}
