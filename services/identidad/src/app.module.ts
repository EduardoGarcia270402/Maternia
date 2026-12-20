import { Module } from '@nestjs/common';
import { AutenticacionModule } from '@maternia/shared/nest';
import { PrismaModule } from './prisma/prisma.module';
import { AuditoriaService } from './common/auditoria.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { ClavesService } from './auth/claves.service';
import { CodigoService } from './auth/codigo.service';
import { MailService } from './auth/mail.service';
import { AuditoriaController, CuentasController, SolicitudesController } from './cuentas/cuentas.controller';
import { CuentasService } from './cuentas/cuentas.service';

@Module({
  imports: [PrismaModule, AutenticacionModule],
  controllers: [AuthController, CuentasController, SolicitudesController, AuditoriaController],
  providers: [AuthService, ClavesService, CodigoService, MailService, AuditoriaService, CuentasService]
})
export class AppModule {}
