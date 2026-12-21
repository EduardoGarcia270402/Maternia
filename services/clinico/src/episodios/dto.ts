import { Equals, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export class AbrirEpisodioDto {
  @IsIn(['EMBARAZO', 'PLANIFICACION'], { message: 'Elige el tipo de episodio' }) tipo!: 'EMBARAZO' | 'PLANIFICACION';
  @IsOptional() @Matches(ISO, { message: 'La fecha de inicio no es válida' }) inicio?: string;
  @IsOptional() @Matches(ISO, { message: 'La fecha de última menstruación no es válida' }) fum?: string;
  @IsOptional() @IsString() @MaxLength(60) metodo?: string;
  @IsOptional() @Equals(true) cerrarPlanificacion?: boolean;
}
export class CerrarEpisodioDto {
  @IsString({ message: 'Elige el motivo de cierre' }) @MaxLength(60) motivo!: string;
  @IsOptional() @Matches(ISO, { message: 'La fecha de cierre no es válida' }) fecha?: string;
}
