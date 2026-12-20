import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { COOKIE_ACCESO, COOKIE_REFRESCO, ROLES, UsuarioToken } from '@maternia/shared';
import { leerCookie, Publico, Roles, UsuarioActual } from '@maternia/shared/nest';
import { ClavesService } from './claves.service';
import { ACCESO_SEGUNDOS, AuthService, REFRESCO_HORAS } from './auth.service';
import { ActivarDto, LoginDto } from '../cuentas/dto';

const opciones = (maxAge: number, path: string) => ({ httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', maxAge, path });

@Controller()
export class AuthController {
  constructor(private auth: AuthService, private claves: ClavesService) {}

  private poner(res: Response, t: { acceso: string; refresco: string }) {
    res.cookie(COOKIE_ACCESO, t.acceso, opciones(ACCESO_SEGUNDOS * 1000, '/'));
    res.cookie(COOKIE_REFRESCO, t.refresco, opciones(REFRESCO_HORAS * 3600_000, '/api/identidad/auth'));
  }

  @Publico() @Get('health') health() { return { ok: true, servicio: 'identidad' }; }
  @Publico() @Get('.well-known/jwks.json') jwks() { return this.claves.jwks(); }

  @Publico() @Post('auth/login') @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.login(dto.correo, dto.contrasena);
    this.poner(res, r); return r.usuario;
  }
  @Publico() @Post('auth/refresh') @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const r = await this.auth.refrescar(leerCookie(req.headers.cookie, COOKIE_REFRESCO));
    this.poner(res, r); return r.usuario;
  }
  @Publico() @Post('auth/logout') @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.cerrar(leerCookie(req.headers.cookie, COOKIE_REFRESCO));
    res.clearCookie(COOKIE_ACCESO, { path: '/' });
    res.clearCookie(COOKIE_REFRESCO, { path: '/api/identidad/auth' });
    return { ok: true };
  }
  @Publico() @Post('auth/activar') @HttpCode(200)
  activar(@Body() dto: ActivarDto) { return this.auth.activar(dto.correo, dto.codigo, dto.contrasena); }

  @Roles(ROLES.OBSTETRA, ROLES.ENFERMERIA, ROLES.ADMIN_TECNICO) @Get('auth/me')
  me(@UsuarioActual() u: UsuarioToken) { return this.auth.me(u.id); }
}
