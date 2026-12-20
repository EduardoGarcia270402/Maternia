import { IsISO8601, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class FechaHoraDto {
  @IsISO8601({ strict: true }, { message: 'La fecha y hora de la cita no son válidas' }) fechaHora!: string;
}
export class CitaSueltaDto extends FechaHoraDto {
  @IsUUID('all', { message: 'Selecciona la paciente' }) pacienteId!: string;
}
export class ReprogramarDto extends FechaHoraDto {
  @IsString({ message: 'Explica el motivo del cambio' }) @MinLength(5, { message: 'Explica el motivo del cambio (mínimo 5 caracteres)' }) @MaxLength(300) motivo!: string;
}
export class MotivoDto {
  @IsString({ message: 'Explica el motivo' }) @MinLength(5, { message: 'Explica el motivo (mínimo 5 caracteres)' }) @MaxLength(300) motivo!: string;
}
export class FiltroCitasDto {
  @IsOptional() desde?: string;
  @IsOptional() hasta?: string;
}
