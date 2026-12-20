import { CanActivate, createParamDecorator, ExecutionContext, ForbiddenException, Global, Injectable, Module, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { COOKIE_ACCESO, Rol, UsuarioToken } from '../roles';
import { leerCookie } from './cookies';
import { JwtVerifier } from './jwt-verifier';

export const Roles = (...roles: Rol[]) => SetMetadata('roles', roles);
export const Publico = () => SetMetadata('publico', true);
/** Solo otros servicios con token interno. */
export const Interno = () => SetMetadata('interno', true);
export const UsuarioActual = createParamDecorator((_: unknown, ctx: ExecutionContext): UsuarioToken => ctx.switchToHttp().getRequest().usuario);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private verifier: JwtVerifier) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('publico', targets)) return true;
    const req = ctx.switchToHttp().getRequest();
    const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (this.reflector.getAllAndOverride<boolean>('interno', targets)) {
      if (!bearer) throw new UnauthorizedException('Se requiere un token interno');
      req.servicio = this.verifier.verificarInterno(bearer);
      return true;
    }
    const token = leerCookie(req.headers.cookie, COOKIE_ACCESO) ?? bearer;
    if (!token) throw new UnauthorizedException('Inicia sesión para continuar');
    req.usuario = await this.verifier.verificar(token);
    return true;
  }
}

/** Denegar por defecto: cada ruta declara @Roles, @Publico o @Interno. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('publico', targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>('interno', targets)) return true;
    const roles = this.reflector.getAllAndOverride<Rol[]>('roles', targets);
    const usuario = ctx.switchToHttp().getRequest().usuario as UsuarioToken | undefined;
    if (roles?.length && usuario && roles.includes(usuario.rol)) return true;
    throw new ForbiddenException('Tu rol no tiene permiso para esta operación');
  }
}

@Global()
@Module({
  providers: [JwtVerifier, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_GUARD, useClass: RolesGuard }],
  exports: [JwtVerifier]
})
export class AutenticacionModule {}
