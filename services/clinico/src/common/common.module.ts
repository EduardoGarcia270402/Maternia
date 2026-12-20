import { Global, Module } from '@nestjs/common';
import { AuditoriaService } from './auditoria.service';
import { CatalogosService } from './catalogos.service';
import { OutboxService } from '../outbox/outbox.service';

@Global()
@Module({ providers: [AuditoriaService, CatalogosService, OutboxService], exports: [AuditoriaService, CatalogosService, OutboxService] })
export class CommonModule {}
