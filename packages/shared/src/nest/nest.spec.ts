import { generateKeyPairSync } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { ArgumentsHost, BadRequestException, ForbiddenException, HttpException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorFilter, crearValidationPipe } from './http';
import { AuthGuard, RolesGuard } from './guards';
import { JwtVerifier, firmarTokenInterno } from './jwt-verifier';
import { leerCookie } from './cookies';
import { llamarInterno } from './cliente-interno';
import { INTERNAL_AUDIENCE, JWT_AUDIENCE, JWT_ISSUER } from '../roles';
import { IsInt, IsString } from 'class-validator';

const par = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otra = generateKeyPairSync('rsa', { modulusLength: 2048 });
const firmar = (claims: object, clave = par.privateKey, opts: jwt.SignOptions = {}) => jwt.sign(claims, clave, { algorithm: 'RS256', subject: 'u1', issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: 60, ...opts });

describe('leerCookie', () => {
  it('lee, decodifica y tolera cabeceras ausentes o malformadas', () => {
    expect(leerCookie('a=1; maternia_at=abc%20def; b=2', 'maternia_at')).toBe('abc def');
    expect(leerCookie(undefined, 'x')).toBeUndefined(); expect(leerCookie('x=%E0%A4%A', 'x')).toBeUndefined(); expect(leerCookie('otra=1', 'x')).toBeUndefined();
  });
});

describe('JwtVerifier', () => {
  const previo = { ...process.env };
  beforeEach(() => { process.env.JWT_PUBLIC_KEY = Buffer.from(par.publicKey.export({ type: 'spki', format: 'pem' }) as string).toString('base64'); process.env.INTERNAL_SECRET = 's'.repeat(40); });
  afterEach(() => { process.env = { ...previo }; jest.restoreAllMocks(); });

  it('acepta un token firmado por Identidad y devuelve el usuario', async () => {
    expect(await new JwtVerifier().verificar(firmar({ nombre: 'Ana Paz', rol: 'OBSTETRA' }))).toEqual({ id: 'u1', nombre: 'Ana Paz', rol: 'OBSTETRA' });
  });
  it.each([
    ['firma de otra clave', () => firmar({ rol: 'OBSTETRA' }, otra.privateKey)],
    ['token vencido', () => firmar({ rol: 'OBSTETRA' }, par.privateKey, { expiresIn: -10 })],
    ['emisor incorrecto', () => firmar({ rol: 'OBSTETRA' }, par.privateKey, { issuer: 'otro' })],
    ['audiencia incorrecta', () => firmar({ rol: 'OBSTETRA' }, par.privateKey, { audience: 'otra' })],
    ['rol inexistente', () => firmar({ rol: 'SUPERADMIN' })],
    ['texto que no es un token', () => 'esto-no-es-un-jwt'],
    ['algoritmo none', () => jwt.sign({ rol: 'OBSTETRA' }, '', { algorithm: 'none' as any, subject: 'u1', issuer: JWT_ISSUER, audience: JWT_AUDIENCE })]
  ])('rechaza %s', async (_n, token) => { await expect(new JwtVerifier().verificar(token())).rejects.toBeInstanceOf(UnauthorizedException); });

  it('sin clave fija descarga las claves de Identidad (JWKS) y las reutiliza', async () => {
    delete process.env.JWT_PUBLIC_KEY;
    const jwk = { ...par.publicKey.export({ format: 'jwk' }), kid: 'k1' };
    const f = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ keys: [jwk] }) } as Response);
    const v = new JwtVerifier();
    const t = firmar({ nombre: 'X', rol: 'ENFERMERIA' }, par.privateKey, { keyid: 'k1' });
    expect((await v.verificar(t)).rol).toBe('ENFERMERIA');
    await v.verificar(t);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('si Identidad no responde rechaza en lugar de aceptar', async () => {
    delete process.env.JWT_PUBLIC_KEY;
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('sin red'));
    await expect(new JwtVerifier().verificar(firmar({ rol: 'OBSTETRA' }, par.privateKey, { keyid: 'k9' }))).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('valida el token entre servicios', () => {
    const v = new JwtVerifier();
    expect(v.verificarInterno(firmarTokenInterno('clinico'))).toBe('clinico');
    expect(() => v.verificarInterno(jwt.sign({ svc: 'x' }, 'otro-secreto-distinto-de-40-caracteres!!', { audience: INTERNAL_AUDIENCE }))).toThrow(UnauthorizedException);
    expect(() => v.verificarInterno(jwt.sign({ svc: 'x' }, 's'.repeat(40), { audience: 'otra' }))).toThrow(UnauthorizedException);
    delete process.env.INTERNAL_SECRET;
    expect(() => v.verificarInterno('x')).toThrow(UnauthorizedException);
    expect(() => firmarTokenInterno('clinico')).toThrow('INTERNAL_SECRET');
  });
});

const contexto = (req: any, meta: Record<string, unknown> = {}) => {
  const reflector = { getAllAndOverride: (k: string) => meta[k] } as unknown as Reflector;
  return { reflector, ctx: { getHandler: () => 0, getClass: () => 0, switchToHttp: () => ({ getRequest: () => req }) } as any };
};

describe('AuthGuard y RolesGuard', () => {
  const verifier = { verificar: jest.fn(), verificarInterno: jest.fn() } as unknown as JwtVerifier;
  beforeEach(() => jest.resetAllMocks());
  it('las rutas públicas no piden sesión', async () => { const { reflector, ctx } = contexto({ headers: {} }, { publico: true }); expect(await new AuthGuard(reflector, verifier).canActivate(ctx)).toBe(true); });
  it('sin cookie ni token responde 401', async () => { const { reflector, ctx } = contexto({ headers: {} }); await expect(new AuthGuard(reflector, verifier).canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException); });
  it('toma el token de la cookie o del encabezado Authorization', async () => {
    (verifier.verificar as jest.Mock).mockResolvedValue({ id: 'u1', rol: 'OBSTETRA' });
    const a = contexto({ headers: { cookie: 'maternia_at=tok1' } }); await new AuthGuard(a.reflector, verifier).canActivate(a.ctx);
    expect(verifier.verificar).toHaveBeenLastCalledWith('tok1'); expect(a.ctx.switchToHttp().getRequest().usuario.id).toBe('u1');
    const b = contexto({ headers: { authorization: 'Bearer tok2' } }); await new AuthGuard(b.reflector, verifier).canActivate(b.ctx);
    expect(verifier.verificar).toHaveBeenLastCalledWith('tok2');
  });
  it('las rutas internas exigen el token entre servicios, no el de una persona', async () => {
    (verifier.verificarInterno as jest.Mock).mockReturnValue('clinico');
    const sin = contexto({ headers: { cookie: 'maternia_at=tok' } }, { interno: true });
    await expect(new AuthGuard(sin.reflector, verifier).canActivate(sin.ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    const con = contexto({ headers: { authorization: 'Bearer svc' } }, { interno: true });
    expect(await new AuthGuard(con.reflector, verifier).canActivate(con.ctx)).toBe(true);
    expect(con.ctx.switchToHttp().getRequest().servicio).toBe('clinico');
  });
  it('RolesGuard niega por defecto y permite solo los roles declarados', () => {
    const permitido = contexto({ usuario: { rol: 'OBSTETRA' } }, { roles: ['OBSTETRA', 'ENFERMERIA'] });
    expect(new RolesGuard(permitido.reflector).canActivate(permitido.ctx)).toBe(true);
    const otroRol = contexto({ usuario: { rol: 'ADMIN_TECNICO' } }, { roles: ['OBSTETRA'] });
    expect(() => new RolesGuard(otroRol.reflector).canActivate(otroRol.ctx)).toThrow(ForbiddenException);
    const sinDeclarar = contexto({ usuario: { rol: 'OBSTETRA' } });
    expect(() => new RolesGuard(sinDeclarar.reflector).canActivate(sinDeclarar.ctx)).toThrow(ForbiddenException);
    expect(new RolesGuard(contexto({}, { publico: true }).reflector).canActivate(contexto({}, { publico: true }).ctx)).toBe(true);
    expect(new RolesGuard(contexto({}, { interno: true }).reflector).canActivate(contexto({}, { interno: true }).ctx)).toBe(true);
  });
});

describe('ErrorFilter y validación', () => {
  const respuesta = () => { const r: any = { status: jest.fn(() => r), json: jest.fn(() => r) }; return r; };
  const host = (r: any) => ({ switchToHttp: () => ({ getResponse: () => r }) }) as unknown as ArgumentsHost;
  it('unifica los errores HTTP con el mensaje como texto y conserva los datos extra', () => {
    const r = respuesta();
    new ErrorFilter().catch(new BadRequestException({ message: ['uno', 'dos'], pacienteId: 'p1' }), host(r));
    expect(r.status).toHaveBeenCalledWith(400);
    expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'uno. dos', pacienteId: 'p1', statusCode: 400 }));
    const s = respuesta(); new ErrorFilter().catch(new HttpException('texto', 418), host(s)); expect(s.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'texto' }));
  });
  it('un error inesperado no expone detalles internos', () => {
    const r = respuesta();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    new ErrorFilter().catch(new Error('SELECT * FROM secreto'), host(r));
    expect(r.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(r.json.mock.calls[0][0])).not.toContain('SELECT');
  });
  class Dto { @IsString({ message: 'Ingresa el nombre' }) nombre!: string; @IsInt({ message: 'La edad debe ser un número' }) edad!: number; }
  it('el pipe devuelve el primer mensaje en español y rechaza campos desconocidos', async () => {
    const pipe = crearValidationPipe();
    const meta = { type: 'body' as const, metatype: Dto };
    const e1: any = await pipe.transform({ edad: 'x' }, meta).catch(e => e);
    expect(e1.getResponse().message).toBe('Ingresa el nombre');
    expect(e1.getResponse().errores).toHaveLength(2);
    const e2: any = await pipe.transform({ nombre: 'a', edad: 3, intruso: 1 }, meta).catch(e => e);
    expect(e2).toBeInstanceOf(BadRequestException);
    expect(await pipe.transform({ nombre: 'a', edad: 3 }, meta)).toMatchObject({ nombre: 'a', edad: 3 });
  });
});

describe('llamarInterno', () => {
  beforeEach(() => { process.env.INTERNAL_SECRET = 's'.repeat(40); });
  afterEach(() => jest.restoreAllMocks());
  it('firma la llamada y devuelve el cuerpo', async () => {
    const f = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ ok: 1 }) } as Response);
    expect(await llamarInterno('clinico', 'http://x/y', 'POST', { a: 1 })).toEqual({ ok: 1 });
    expect((f.mock.calls[0][1] as any).headers.Authorization).toMatch(/^Bearer /);
  });
  it('traduce una caída o un rechazo en 503', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('x'));
    await expect(llamarInterno('clinico', 'http://x', 'GET')).rejects.toThrow('no responde');
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ ok: false, status: 500 } as Response);
    await expect(llamarInterno('clinico', 'http://x', 'GET')).rejects.toThrow('rechazó');
  });
});
