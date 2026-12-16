import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './module';
import cookieParser from 'cookie-parser';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());
  app.enableCors({origin: process.env.WEB_ORIGIN || 'http://localhost:5173', credentials: true});
  app.setGlobalPrefix('api/v1');
  await app.listen(Number(process.env.PORT || 3000));
}
void bootstrap();
