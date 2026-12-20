import { Controller, Get, Post, Patch, Body, Req, Res, Param, BadRequestException, Inject } from '@nestjs/common';
import { Request, Response } from 'express';
import { Role } from '@prisma/client';
import { Service } from './service';
import { telegramStatus } from './communication';
import { validEcuadorId, validEmail } from './identity';
import { MailVerification } from './mail-verification';
const O=Role.OBSTETRA,A=Role.ADMIN_TECNICO;
@Controller()
export class IdentityController {
 constructor(@Inject(Service) private s:Service,@Inject(MailVerification) private mail=new MailVerification()){}
 async auth(req:Request,roles:Role[]){const u=await this.s.user(req.cookies?.maternia);this.s.requireRole(u.role,roles);return u}
 @Get('health') health(){return {ok:true,service:'identity'}}
 @Get('telegram/status') async telegram(@Req() r:Request){await this.auth(r,[O,A]);return {...await telegramStatus(),mode:process.env.TELEGRAM_MODE||'simulated'}}
 @Post('login') async login(@Body() b:any,@Res({passthrough:true}) res:Response){
  const r=await this.s.login(this.s.required(b.email),this.s.required(b.password));
  res.cookie('maternia',r.token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:28800000});return r.user;
 }
 @Get('me') async me(@Req() r:Request){const u=await this.s.user(r.cookies?.maternia);return {id:u.id,name:u.name,role:u.role}}
 @Post('logout') async logout(@Req() r:Request,@Res({passthrough:true}) res:Response){await this.s.db.session.deleteMany({where:{tokenHash:this.s.digest(r.cookies?.maternia||'')}});res.clearCookie('maternia');return {ok:true}}
 @Get('users') async users(@Req() r:Request){await this.auth(r,[A]);return this.s.db.user.findMany({select:{id:true,email:true,nationalId:true,name:true,role:true,active:true}})}
 @Post('users') async user(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[A]);
  if(!b||typeof b.approvedBy!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.approvedBy))throw new BadRequestException('Seleccione una obstetra aprobadora válida');
  const email=this.s.required(b.email).toLowerCase();
  if(!validEmail(email)||!validEcuadorId(b.nationalId))throw new BadRequestException('Correo o cédula ecuatoriana inválidos');
  if(await this.s.db.user.findFirst({where:{OR:[{email},{nationalId:b.nationalId}]}}))throw new BadRequestException('Correo o cédula registrados');
  const approver=await this.s.db.user.findFirst({where:{id:b.approvedBy,role:O,active:true}});
  if(!approver||!Object.values(Role).includes(b.role)||this.s.required(b.password).length<12)throw new BadRequestException('Aprobación y contraseña de 12 caracteres requeridas');
  const name=this.s.required(b.name);
  this.mail.consume(u.id,email,b.verificationToken);
  const x=await this.s.db.user.create({data:{email,nationalId:b.nationalId,name,role:b.role,passwordHash:this.s.hash(b.password),active:true,approvedBy:approver.id}});
  await this.s.db.audit.create({data:{userId:u.id,action:'CREATE',entity:'User',entityId:x.id,result:'Rol inicial: '+x.role}});return {id:x.id}}
 @Patch('users/:id/role') async changeRole(@Req() r:Request,@Param('id') id:string,@Body() b:any){
  const u=await this.auth(r,[A]);if(!Object.values(Role).includes(b.role))throw new BadRequestException('Rol inválido');
  if(id===u.id)throw new BadRequestException('No puedes cambiar tu propio rol');
  const previous=await this.s.db.user.findUniqueOrThrow({where:{id}});
  if(previous.role===b.role)return {ok:true};
  await this.s.db.$transaction([
   this.s.db.user.update({where:{id},data:{role:b.role}}),
   this.s.db.session.deleteMany({where:{userId:id}}),
   this.s.db.audit.create({data:{userId:u.id,action:'ROLE_CHANGE',entity:'User',entityId:id,result:previous.role+' → '+b.role}})
  ]);return {ok:true}
 }
 @Get('users/:id/history') async userHistory(@Req() r:Request,@Param('id') id:string){
  await this.auth(r,[A]);
  const rows=await this.s.db.audit.findMany({where:{entity:'User',entityId:id},orderBy:{createdAt:'desc'}});
  const actors=await this.s.db.user.findMany({where:{id:{in:[...new Set(rows.map(x=>x.userId).filter((id):id is string=>id!==null))]}},select:{id:true,name:true}});
  return rows.map(x=>({...x,actor:actors.find(a=>a.id===x.userId)?.name||x.userId}));
 }
 @Post('users/check-email') async checkEmail(@Req() r:Request,@Body() b:any){
  await this.auth(r,[A]);if(!validEmail(b.email))throw new BadRequestException('Formato de correo inválido');
  const exists=await this.s.db.user.findUnique({where:{email:b.email.toLowerCase()}});
  return {formatValid:true,available:!exists,ownershipVerified:false};
 }
 @Post('users/email-challenge') async emailChallenge(@Req() r:Request,@Body() b:any){
  const u=await this.auth(r,[A]);if(!validEmail(b.email))throw new BadRequestException('Correo inválido');
  const email=b.email.toLowerCase();
  if(await this.s.db.user.findUnique({where:{email}}))throw new BadRequestException('Correo registrado');
  await this.mail.send(u.id,email);return {ok:true};
 }
 @Post('users/verify-email') async verifyEmail(@Req() r:Request,@Body() b:any){
  const u=await this.auth(r,[A]);if(!validEmail(b.email))throw new BadRequestException('Correo inválido');
  return {token:this.mail.verify(u.id,b.email,b.code)};
 }
 @Patch('users/:id') async suspend(@Req() r:Request,@Param('id') id:string){const u=await this.auth(r,[A]);if(id===u.id)throw new BadRequestException('No puedes suspender tu propia cuenta');await this.s.db.$transaction([this.s.db.user.update({where:{id},data:{active:false}}),this.s.db.session.deleteMany({where:{userId:id}}),this.s.db.audit.create({data:{userId:u.id,action:'SUSPEND',entity:'User',entityId:id,result:'Cuenta suspendida'}})]);return {ok:true}}
 @Get('audit') async audit(@Req() r:Request){await this.auth(r,[A]);return this.s.db.audit.findMany({orderBy:{createdAt:'desc'},take:200})}
}
