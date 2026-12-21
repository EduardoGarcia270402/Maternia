import { Type, Transform } from 'class-transformer';
import { Equals, IsArray, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { GRUPOS_SANGUINEOS } from '@maternia/shared';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const entero = (nombre: string) => [IsInt({ message: `${nombre} debe ser un número entero` }), Min(0, { message: `${nombre} no puede ser negativo` }), Max(20, { message: `${nombre} no puede superar 20` })];
const aplicar = (...d: PropertyDecorator[]) => (t: object, k: string | symbol) => d.forEach(x => x(t, k));

export class AntecedentesDto {
  @IsIn(['EMBARAZO', 'PLANIFICACION'], { message: 'Elige el motivo de ingreso' }) motivoIngreso!: 'EMBARAZO' | 'PLANIFICACION';
  @aplicar(...entero('Gestas')) gestas!: number;
  @aplicar(...entero('Partos')) partos!: number;
  @aplicar(...entero('Cesáreas')) cesareas!: number;
  @aplicar(...entero('Abortos')) abortos!: number;
  @IsOptional() @Matches(ISO, { message: 'La fecha de última menstruación no es válida' }) fum?: string;
  @IsOptional() @IsIn([...GRUPOS_SANGUINEOS], { message: 'Elige un grupo sanguíneo de la lista' }) grupoSanguineo?: string;
  @IsArray({ message: 'Los antecedentes personales deben ser una lista' }) @IsString({ each: true }) personales!: string[];
  @IsArray({ message: 'Los antecedentes familiares deben ser una lista' }) @IsString({ each: true }) familiares!: string[];
  @IsString({ message: 'Indica las alergias o escribe «Ninguna conocida»' }) @MinLength(2, { message: 'Indica las alergias o escribe «Ninguna conocida»' }) @MaxLength(300) @trim() alergias!: string;
  @IsOptional() @IsString() @MaxLength(1000) @trim() observaciones?: string;
}

export class CrearPacienteDto {
  @Equals(true, { message: 'La paciente debe aceptar el tratamiento de sus datos para poder registrarla' }) consentimientoDatos!: boolean;
  @IsIn(['CEDULA', 'PASAPORTE'], { message: 'Elige el tipo de documento' }) tipoDocumento!: 'CEDULA' | 'PASAPORTE';
  @IsString({ message: 'Ingresa el número de documento' }) @trim() documento!: string;
  @IsString({ message: 'Ingresa los nombres' }) @MinLength(2, { message: 'Ingresa los nombres' }) @MaxLength(80) @trim() nombres!: string;
  @IsString({ message: 'Ingresa los apellidos' }) @MinLength(2, { message: 'Ingresa los apellidos' }) @MaxLength(80) @trim() apellidos!: string;
  @Matches(ISO, { message: 'La fecha de nacimiento no es válida' }) fechaNacimiento!: string;
  @IsOptional() @Matches(/^[0-9+ ]{7,15}$/, { message: 'El teléfono solo admite números (7 a 15 dígitos)' }) telefono?: string;
  @IsOptional() @IsString() foto?: string;
  @ValidateNested() @Type(() => AntecedentesDto) antecedentes!: AntecedentesDto;
  @IsOptional() @IsString() @MinLength(10, { message: 'Explica en una frase por qué no es la misma paciente (mínimo 10 caracteres)' }) @MaxLength(300) confirmarDuplicado?: string;
}

export class VerificarDuplicadoDto {
  @IsIn(['CEDULA', 'PASAPORTE']) tipoDocumento!: 'CEDULA' | 'PASAPORTE';
  @IsOptional() @IsString() @trim() documento?: string;
  @IsOptional() @IsString() @trim() nombres?: string;
  @IsOptional() @IsString() @trim() apellidos?: string;
  @IsOptional() @Matches(ISO) fechaNacimiento?: string;
}

export class CambiosAntecedentesDto {
  @IsOptional() @aplicar(...entero('Gestas')) gestas?: number;
  @IsOptional() @aplicar(...entero('Partos')) partos?: number;
  @IsOptional() @aplicar(...entero('Cesáreas')) cesareas?: number;
  @IsOptional() @aplicar(...entero('Abortos')) abortos?: number;
  @IsOptional() @Matches(ISO) fum?: string;
  @IsOptional() @IsIn([...GRUPOS_SANGUINEOS]) grupoSanguineo?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) personales?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) familiares?: string[];
  @IsOptional() @IsString() @MinLength(2) @MaxLength(300) @trim() alergias?: string;
  @IsOptional() @IsString() @MaxLength(1000) @trim() observaciones?: string;
}
export class CambiosPacienteDto {
  @IsOptional() @IsIn(['CEDULA', 'PASAPORTE']) tipoDocumento?: 'CEDULA' | 'PASAPORTE';
  @IsOptional() @IsString() @trim() documento?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) @trim() nombres?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) @trim() apellidos?: string;
  @IsOptional() @Matches(ISO) fechaNacimiento?: string;
  @IsOptional() @Matches(/^[0-9+ ]{7,15}$/, { message: 'El teléfono solo admite números (7 a 15 dígitos)' }) telefono?: string;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => CambiosAntecedentesDto) antecedentes?: CambiosAntecedentesDto;
}
export class CorregirPacienteDto {
  @IsString({ message: 'Explica el motivo de la corrección' }) @MinLength(5, { message: 'Explica el motivo de la corrección (mínimo 5 caracteres)' }) @MaxLength(300) @trim() motivo!: string;
  @IsObject() @ValidateNested() @Type(() => CambiosPacienteDto) cambios!: CambiosPacienteDto;
}
