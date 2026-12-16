import { Module } from '@nestjs/common';
import { ApiController } from './routes';
import { Service } from './service';
@Module({controllers:[ApiController],providers:[Service]})
export class AppModule {}
