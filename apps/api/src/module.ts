import { Module } from '@nestjs/common';
import { ApiController } from './routes';
import { Service } from './service';
import { MailVerification } from './mail-verification';
@Module({controllers:[ApiController],providers:[Service,MailVerification]})
export class AppModule {}
