import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export class RecomendacionNuevaDto {
  @IsString({ message: 'Escribe la recomendación' }) @MinLength(3, { message: 'La recomendación es demasiado corta' }) @MaxLength(500, { message: 'La recomendación no puede superar 500 caracteres' }) texto!: string;
  @IsBoolean({ message: 'Indica si se autoriza enviarla por Telegram' }) autorizar!: boolean;
}
export class ProximoControlDto {
  @IsISO8601({ strict: true }, { message: 'La fecha y hora de la próxima cita no son válidas' }) fechaHora!: string;
}
export class RegistrarAtencionDto {
  @IsUUID('all', { message: 'Selecciona el episodio' }) episodioId!: string;
  @Matches(ISO, { message: 'La fecha de la consulta no es válida' }) fecha!: string;
  @IsString({ message: 'Elige el motivo de la consulta' }) @MaxLength(60) motivo!: string;
  @IsString({ message: 'Registra las observaciones de la consulta' }) @MinLength(3, { message: 'Registra las observaciones de la consulta' }) @MaxLength(4000) notas!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => RecomendacionNuevaDto) recomendaciones?: RecomendacionNuevaDto[];
  @IsOptional() @ValidateNested() @Type(() => ProximoControlDto) proximoControl?: ProximoControlDto;
}
export class CorregirConsultaDto {
  @IsString({ message: 'Explica el motivo de la corrección' }) @MinLength(5, { message: 'Explica el motivo de la corrección (mínimo 5 caracteres)' }) @MaxLength(300) motivoCorreccion!: string;
  @IsOptional() @IsString() @MaxLength(60) motivo?: string;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(4000) notas?: string;
}
export class AutorizarDto {
  @IsBoolean() autorizar!: boolean;
}
