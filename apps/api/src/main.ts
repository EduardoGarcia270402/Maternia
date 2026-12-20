import 'reflect-metadata';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './module';
import cookieParser from 'cookie-parser';
import { PrismaFilter } from './prisma-filter';
async function bootstrap() {
  config({path:resolve(process.cwd(),'../../.env')});
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());
  app.useGlobalFilters(new PrismaFilter());
  app.enableCors({origin: process.env.WEB_ORIGIN || 'http://localhost:5173', credentials: true});
  app.setGlobalPrefix('api/v1');
  await app.listen(Number(process.env.PORT || 3000));
}
void bootstrap();
