import { Module } from '@nestjs/common';
import { AutenticacionModule } from '@maternia/shared/nest';
import { PrismaModule } from './prisma/prisma.module';
import { AuditoriaService } from './common/auditoria.service';
import { ComunicacionesController } from './comunicaciones.controller';
import { ContactosService } from './contactos/contactos.service';
import { MensajesService } from './mensajes/mensajes.service';
import { BotService } from './telegram/bot.service';
import { TelegramAdapter } from './telegram/telegram.adapter';

@Module({
  imports: [PrismaModule, AutenticacionModule],
  controllers: [ComunicacionesController],
  providers: [AuditoriaService, ContactosService, MensajesService, BotService, TelegramAdapter]
})
export class AppModule {}
