import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';
export const uuid = () => new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Selecciona un registro válido') });
