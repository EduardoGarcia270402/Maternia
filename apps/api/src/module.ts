import { Module } from '@nestjs/common';
import { ApiController } from './routes';
import { Service } from './service';
import { SessionClient } from './session-client';
@Module({controllers:[ApiController],providers:[Service,SessionClient]})
export class AppModule {}
