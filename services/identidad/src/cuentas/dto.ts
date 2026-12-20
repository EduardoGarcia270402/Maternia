import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
export class LoginDto {
  @IsString({ message: 'Ingresa tu correo' }) @MaxLength(254) @trim() correo!: string;
  @IsString({ message: 'Ingresa tu contraseña' }) @MaxLength(128) contrasena!: string;
}
export class ActivarDto {
  @IsString({ message: 'Ingresa tu correo' }) @MaxLength(254) @trim() correo!: string;
  @Matches(/^\d{6}$/, { message: 'El código tiene 6 dígitos' }) codigo!: string;
  @IsString({ message: 'Elige una contraseña' }) @MaxLength(128) contrasena!: string;
}
export class SolicitarAltaDto {
  @IsString({ message: 'Ingresa el correo institucional' }) @MaxLength(254) @trim() correo!: string;
  @IsString({ message: 'Ingresa la cédula' }) @trim() cedula!: string;
  @IsString({ message: 'Ingresa los nombres' }) @MinLength(2, { message: 'Ingresa los nombres' }) @MaxLength(80) @trim() nombres!: string;
  @IsString({ message: 'Ingresa los apellidos' }) @MinLength(2, { message: 'Ingresa los apellidos' }) @MaxLength(80) @trim() apellidos!: string;
  @IsIn(['OBSTETRA', 'ENFERMERIA'], { message: 'Elige Obstetra o Enfermería. Los administradores no se crean desde la aplicación' }) rol!: 'OBSTETRA' | 'ENFERMERIA';
}
export class EditarCuentaDto {
  @IsOptional() @IsString() @MinLength(2, { message: 'Ingresa los nombres' }) @MaxLength(80) @trim() nombres?: string;
  @IsOptional() @IsString() @MinLength(2, { message: 'Ingresa los apellidos' }) @MaxLength(80) @trim() apellidos?: string;
}
export class CambiarRolDto {
  @IsIn(['OBSTETRA', 'ENFERMERIA'], { message: 'Elige Obstetra o Enfermería' }) rol!: 'OBSTETRA' | 'ENFERMERIA';
}
export class ResolverDto {
  @IsBoolean({ message: 'Indica si apruebas o rechazas' }) aprobar!: boolean;
  @IsOptional() @IsString() @MaxLength(300) @trim() motivo?: string;
}
