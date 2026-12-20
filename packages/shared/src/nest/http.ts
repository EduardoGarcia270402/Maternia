import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter, HttpException, INestApplication, Logger, ValidationError, ValidationPipe } from '@nestjs/common';

function aplanar(errors: ValidationError[], prefijo = ''): { campo: string; mensaje: string }[] {
  return errors.flatMap(e => {
    const campo = prefijo + e.property;
    const propios = Object.values(e.constraints ?? {}).map(mensaje => ({ campo, mensaje }));
    return [...propios, ...aplanar(e.children ?? [], campo + '.')];
  });
}

export function crearValidationPipe() {
  return new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true,
    exceptionFactory: errors => {
      const errores = aplanar(errors);
      const mensaje = errores.find(x => !/should not exist/.test(x.mensaje))?.mensaje ?? 'Los datos enviados no son válidos';
      return new BadRequestException({ statusCode: 400, message: mensaje, errores });
    }
  });
}

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Error');
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (error instanceof HttpException) {
      const body = error.getResponse();
      const base = typeof body === 'string' ? { message: body } : (body as Record<string, any>);
      const mensaje = Array.isArray(base.message) ? base.message.join('. ') : base.message;
      return res.status(error.getStatus()).json({ ...base, statusCode: error.getStatus(), message: mensaje ?? 'No se pudo completar la operación' });
    }
    this.log.error(error instanceof Error ? error.stack ?? error.message : String(error));
    return res.status(500).json({ statusCode: 500, message: 'No se pudo completar la operación. Intenta de nuevo.' });
  }
}

export function configurarApp(app: INestApplication, prefijo: string, filtros: ExceptionFilter[] = []) {
  app.setGlobalPrefix(prefijo);
  app.useGlobalPipes(crearValidationPipe());
  app.useGlobalFilters(new ErrorFilter(), ...filtros);
  app.enableShutdownHooks();
}
