import 'reflect-metadata';
import {config} from 'dotenv';
import {resolve} from 'node:path';
import {NestFactory} from '@nestjs/core';
import cookieParser from 'cookie-parser';
import {IdentityModule} from './identity-module';
async function bootstrap(){
 config({path:resolve(process.cwd(),'../../.env')});
 if(!process.env.IDENTITY_DATABASE_URL)throw new Error('IDENTITY_DATABASE_URL es obligatorio');
 process.env.DATABASE_URL=process.env.IDENTITY_DATABASE_URL;
 const app=await NestFactory.create(IdentityModule);
 app.use(cookieParser());
 app.enableCors({origin:process.env.WEB_ORIGIN||'http://localhost:5173',credentials:true});
 app.setGlobalPrefix('api/v1');
 await app.listen(Number(process.env.IDENTITY_PORT||3001));
}
void bootstrap();
