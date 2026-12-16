import { Controller, Get, Post, Patch, Body, Req, Res, Query, Param, BadRequestException } from '@nestjs/common';
import { Request, Response } from 'express';
import { Role, EpisodeType } from '@prisma/client';
import { Service } from './service';
import { calculate } from './dates';
const O=Role.OBSTETRA,N=Role.ENFERMERIA,A=Role.ADMIN_TECNICO;
@Controller()
export class ApiController {
 constructor(private s:Service){}
 async auth(req:Request,roles:Role[]){const u=await this.s.user(req.cookies?.maternia);this.s.requireRole(u.role,roles);return u}
 @Get('health') health(){return {ok:true}}
 @Post('login') async login(@Body() b:any,@Res({passthrough:true}) res:Response){
  const r=await this.s.login(this.s.required(b.email),this.s.required(b.password));
  res.cookie('maternia',r.token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:28800000});return r.user;
 }
 @Get('me') async me(@Req() r:Request){const u=await this.s.user(r.cookies?.maternia);return {id:u.id,name:u.name,role:u.role}}
 @Post('logout') async logout(@Req() r:Request,@Res({passthrough:true}) res:Response){await this.s.db.session.deleteMany({where:{tokenHash:this.s.digest(r.cookies?.maternia||'')}});res.clearCookie('maternia');return {ok:true}}
 @Get('patients') async patients(@Req() r:Request,@Query('q') q=''){await this.auth(r,[O,N]);return this.s.db.patient.findMany({where:{OR:[{name:{contains:q,mode:'insensitive'}},{identifier:{contains:q,mode:'insensitive'}}]},take:100})}
 @Post('patients') async createPatient(@Req() r:Request,@Body() b:any){
  const u=await this.auth(r,[N,O]);const identifier=this.s.required(b.identifier);
  if(await this.s.db.patient.findUnique({where:{identifier}}))throw new BadRequestException('Identificador existente');
  const p=await this.s.db.patient.create({data:{identifier,name:this.s.required(b.name),initialHistory:b.initialHistory||{},createdBy:u.id}});
  await this.s.audit(u.id,'CREATE','Patient',p.id);return p;
 }
 @Get('patients/:id') async patient(@Req() r:Request,@Param('id') id:string){await this.auth(r,[O,N]);return this.s.db.patient.findUniqueOrThrow({where:{id},include:{episodes:true,consultations:true,appointments:true,contacts:true,consents:true}})}
 @Post('episodes') async episode(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!Object.values(EpisodeType).includes(b.type))throw new BadRequestException();const e=await this.s.db.episode.create({data:{patientId:b.patientId,type:b.type,inputs:b.inputs||{}}});await this.s.audit(u.id,'CREATE','Episode',e.id);return e}
 @Post('consultations') async consult(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const e=await this.s.db.episode.findFirstOrThrow({where:{id:b.episodeId,patientId:b.patientId,active:true}});
  const c=await this.s.db.consultation.create({data:{patientId:b.patientId,episodeId:e.id,date:new Date(b.date),reason:this.s.required(b.reason),notes:b.notes||'',authorId:u.id}});await this.s.audit(u.id,'CREATE','Consultation',c.id);return c}
 @Get('rules') async rules(@Req() r:Request){await this.auth(r,[O]);return this.s.db.ruleVersion.findMany()}
 @Post('rules') async rule(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!Number.isInteger(b.intervalDays)||b.intervalDays<1||!Number.isInteger(b.warningDays)||b.warningDays<0||!Number.isInteger(b.reminderDays)||b.reminderDays<0||!b.approved)throw new BadRequestException('Regla incompleta o sin aprobación');
  const v=await this.s.db.ruleVersion.create({data:{code:this.s.required(b.code),version:b.version,type:b.type,method:b.method,intervalDays:b.intervalDays,warningDays:b.warningDays,reminderDays:b.reminderDays,validFrom:new Date(b.validFrom),approvedBy:u.id}});await this.s.audit(u.id,'APPROVE','RuleVersion',v.id);return v}
 @Post('follow-up') async follow(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const e=await this.s.db.episode.findUniqueOrThrow({where:{id:b.episodeId}});const v=await this.s.db.ruleVersion.findUniqueOrThrow({where:{id:b.ruleId}});if(!v.approvedBy||v.type!==e.type||v.validFrom>new Date())throw new BadRequestException('Regla no vigente');const d=calculate(b.inputDate,v.intervalDays,v.warningDays);const f=await this.s.db.followEvent.create({data:{episodeId:e.id,ruleId:v.id,inputDate:new Date(b.inputDate),clinicalDate:new Date(d.clinicalDate),noticeDate:new Date(d.noticeDate)}});await this.s.audit(u.id,'CALCULATE','FollowEvent',f.id);return f}
 @Get('follow-up') async events(@Req() r:Request){await this.auth(r,[O]);return this.s.db.followEvent.findMany({include:{episode:true,rule:true,appointments:true}})}
 @Post('follow-up/:id/confirm') async confirm(@Req() r:Request,@Param('id') id:string){const u=await this.auth(r,[O]);const f=await this.s.db.followEvent.update({where:{id,state:'VIGENTE'},data:{state:'CONFIRMADO',confirmedBy:u.id}});await this.s.audit(u.id,'CONFIRM','FollowEvent',id);return f}
 @Post('appointments') async appointment(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const a=await this.s.db.appointment.create({data:{patientId:b.patientId,eventId:b.eventId,date:new Date(b.date),authorId:u.id}});await this.s.audit(u.id,'CREATE','Appointment',a.id);return a}
 @Post('recommendations') async recommend(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const a=await this.s.db.recommendation.create({data:{consultationId:b.consultationId,text:this.s.required(b.text),authorizedBy:b.authorize?u.id:null,authorizedAt:b.authorize?new Date():null}});await this.s.audit(u.id,'CREATE','Recommendation',a.id);return a}
 @Post('contacts') async contact(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O,N]);if(!b.verified||!b.consent)throw new BadRequestException('Verificación y consentimiento requeridos');const c=await this.s.db.telegramContact.create({data:{patientId:b.patientId,telegramId:this.s.required(b.telegramId),verifiedAt:new Date(),verifiedBy:u.id,active:true}});await this.s.db.consent.create({data:{patientId:b.patientId,purpose:this.s.required(b.purpose),recordedBy:u.id}});await this.s.audit(u.id,'VERIFY','TelegramContact',c.id);return c}
 @Post('messages') async message(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const c=await this.s.db.telegramContact.findFirst({where:{patientId:b.patientId,active:true,verifiedAt:{not:null}}});const consent=await this.s.db.consent.findFirst({where:{patientId:b.patientId,purpose:b.purpose,revokedAt:null}});if(!c||!consent)throw new BadRequestException('Contacto o consentimiento inválido');
  if(b.purpose==='RECOMENDACION'){const rec=await this.s.db.recommendation.findFirst({where:{id:b.recommendationId,authorizedBy:{not:null},consultation:{patientId:b.patientId}}});if(!rec)throw new BadRequestException('Sin autorización')}
  else {const a=await this.s.db.appointment.findFirst({where:{id:b.appointmentId,patientId:b.patientId,state:'CONFIRMADA'}});if(!a)throw new BadRequestException('Cita no confirmada')}
  const m=await this.s.db.message.upsert({where:{key:this.s.required(b.key)},update:{},create:{key:b.key,patientId:b.patientId,contactId:c.id,appointmentId:b.appointmentId,recommendationId:b.recommendationId,scheduledAt:new Date(),state:'SIMULADO',result:'Simulación local'}});await this.s.audit(u.id,'SIMULATE','Message',m.id);return m;
 }
 @Get('users') async users(@Req() r:Request){await this.auth(r,[A]);return this.s.db.user.findMany({select:{id:true,email:true,name:true,role:true,active:true}})}
 @Post('users') async user(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[A]);const approver=await this.s.db.user.findFirst({where:{id:b.approvedBy,role:O,active:true}});if(!approver||!Object.values(Role).includes(b.role)||this.s.required(b.password).length<12)throw new BadRequestException('Aprobación y contraseña de 12 caracteres requeridas');const x=await this.s.db.user.create({data:{email:this.s.required(b.email).toLowerCase(),name:this.s.required(b.name),role:b.role,passwordHash:this.s.hash(b.password),active:true,approvedBy:approver.id}});await this.s.audit(u.id,'CREATE','User',x.id);return {id:x.id}}
 @Patch('users/:id') async suspend(@Req() r:Request,@Param('id') id:string){const u=await this.auth(r,[A]);await this.s.db.user.update({where:{id},data:{active:false}});await this.s.db.session.deleteMany({where:{userId:id}});await this.s.audit(u.id,'SUSPEND','User',id);return {ok:true}}
 @Get('audit') async audit(@Req() r:Request){await this.auth(r,[A]);return this.s.db.audit.findMany({orderBy:{createdAt:'desc'},take:200})}
}
