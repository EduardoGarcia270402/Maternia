import { Type } from 'class-transformer';
import { ArrayMaxSize, Equals, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export class CasoReglaDto {
  @Matches(ISO, { message: 'La fecha de referencia del caso no es válida' }) fechaReferencia!: string;
  @Matches(ISO, { message: 'La fecha clínica esperada del caso no es válida' }) fechaClinicaEsperada!: string;
  @IsOptional() @Matches(ISO) fechaAvisoEsperada?: string;
}
export class ReglaDto {
  @IsIn(['EMBARAZO', 'PLANIFICACION'], { message: 'Elige el proceso de la regla' }) tipo!: 'EMBARAZO' | 'PLANIFICACION';
  @IsOptional() @IsString() @MaxLength(60) metodo?: string;
  @IsInt({ message: 'El intervalo debe ser un número de días' }) @Min(1, { message: 'El intervalo mínimo es 1 día' }) @Max(365, { message: 'El intervalo máximo es 365 días' }) intervaloDias!: number;
  @IsInt({ message: 'El aviso debe ser un número de días' }) @Min(0, { message: 'El aviso no puede ser negativo' }) @Max(120) avisoDias!: number;
  @IsInt({ message: 'La antelación debe ser un número de días' }) @Min(0, { message: 'La antelación no puede ser negativa' }) @Max(60, { message: 'La antelación máxima es 60 días' }) antelacionDias!: number;
  @Matches(ISO, { message: 'La fecha de vigencia no es válida' }) vigenteDesde!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => CasoReglaDto) casos?: CasoReglaDto[];
}
export class CrearReglaDto extends ReglaDto {
  @Equals(true, { message: 'Confirma que revisaste la regla antes de activarla' }) confirmar!: boolean;
}
