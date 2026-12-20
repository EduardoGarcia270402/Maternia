import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaFilter implements ExceptionFilter {
 catch(error:Prisma.PrismaClientKnownRequestError, host:ArgumentsHost){
  const response=host.switchToHttp().getResponse<Response>();
  const status=error.code==='P2025'?404:['P2002','P2003'].includes(error.code)?409:error.code==='P2023'?400:500;
  const message=status===404?'Registro no encontrado. Actualiza la selección.':status===409?'El registro ya existe o está relacionado con otro registro.':status===400?'Datos de selección inválidos.':'No se pudo completar la operación.';
  response.status(status).json({statusCode:status,message});
 }
}
