import 'reflect-metadata';
import { config } from 'dotenv';
import { resolve } from 'node:path';
config({ path: resolve(process.cwd(), '../../.env') });
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configurarApp } from '@maternia/shared/nest';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configurarApp(app, 'api/identidad');
  app.set('trust proxy', 1);
  await app.listen(Number(process.env.IDENTIDAD_PORT || 3001));
}
void bootstrap();
