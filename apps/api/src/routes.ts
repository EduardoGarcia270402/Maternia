import { Controller, Get, Post, Patch, Body, Req, Res, Query, Param, BadRequestException, Inject } from '@nestjs/common';
import { Request, Response } from 'express';
import { Role, EpisodeType } from '@prisma/client';
import { Service } from './service';
import { calculate } from './dates';
import { trafficLight, validPhoto, deliverTelegram, telegramStatus } from './communication';
import { validEcuadorId, validEmail } from './identity';
import { MailVerification } from './mail-verification';
const O=Role.OBSTETRA,N=Role.ENFERMERIA,A=Role.ADMIN_TECNICO;
@Controller()
export class ApiController {
 constructor(@Inject(Service) private s:Service,@Inject(MailVerification) private mail=new MailVerification()){}
 async auth(req:Request,roles:Role[]){const u=await this.s.user(req.cookies?.maternia);this.s.requireRole(u.role,roles);return u}
 @Get('health') health(){return {ok:true}}
 @Get('telegram/status') async telegram(@Req() r:Request){await this.auth(r,[O,A]);return {...await telegramStatus(),mode:process.env.TELEGRAM_MODE||'simulated'}}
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
  if(b.photo&&!validPhoto(b.photo))throw new BadRequestException('Foto PNG o JPEG inválida o demasiado grande');
  const p=await this.s.db.patient.create({data:{identifier,name:this.s.required(b.name),initialHistory:{notes:typeof b.initialHistory?.notes==='string'?b.initialHistory.notes:'',...(b.photo?{photo:b.photo}:{})},createdBy:u.id}});
  await this.s.audit(u.id,'CREATE','Patient',p.id);return p;
 }
 @Get('patients/:id') async patient(@Req() r:Request,@Param('id') id:string){const u=await this.auth(r,[O,N]);if(u.role===N)return this.s.db.patient.findUniqueOrThrow({where:{id}});return this.s.db.patient.findUniqueOrThrow({where:{id},include:{episodes:true,consultations:{include:{recommendations:true},orderBy:{date:'desc'}},appointments:true,contacts:true,consents:true}})}
 @Post('episodes') async episode(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!Object.values(EpisodeType).includes(b.type)||b.type===EpisodeType.PLANIFICACION&&!b.inputs?.method)throw new BadRequestException('Seleccione el método de planificación');const e=await this.s.db.episode.create({data:{patientId:b.patientId,type:b.type,inputs:b.inputs||{}}});await this.s.audit(u.id,'CREATE','Episode',e.id);return e}
 @Post('consultations') async consult(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const e=await this.s.db.episode.findFirstOrThrow({where:{id:b.episodeId,patientId:b.patientId,active:true}});
  const c=await this.s.db.consultation.create({data:{patientId:b.patientId,episodeId:e.id,date:new Date(b.date),reason:this.s.required(b.reason),notes:b.notes||'',authorId:u.id}});await this.s.audit(u.id,'CREATE','Consultation',c.id);return c}
 @Get('rules') async rules(@Req() r:Request){await this.auth(r,[O]);return this.s.db.ruleVersion.findMany()}
 @Post('rules') async rule(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!Number.isInteger(b.intervalDays)||b.intervalDays<1||!Number.isInteger(b.warningDays)||b.warningDays<0||!Number.isInteger(b.reminderDays)||b.reminderDays<0||!b.approved)throw new BadRequestException('Regla incompleta o sin aprobación');
  const v=await this.s.db.ruleVersion.create({data:{code:this.s.required(b.code),version:b.version,type:b.type,method:b.method,intervalDays:b.intervalDays,warningDays:b.warningDays,reminderDays:b.reminderDays,validFrom:new Date(b.validFrom),approvedBy:u.id}});await this.s.audit(u.id,'APPROVE','RuleVersion',v.id);return v}
 @Post('follow-up') async follow(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const e=await this.s.db.episode.findUniqueOrThrow({where:{id:b.episodeId}});const v=await this.s.db.ruleVersion.findUniqueOrThrow({where:{id:b.ruleId}});if(!e.active||!v.approvedBy||v.type!==e.type||v.validFrom>new Date(b.inputDate)||e.type===EpisodeType.PLANIFICACION&&(!v.method||v.method!==(e.inputs as any)?.method))throw new BadRequestException('Regla no vigente o incompatible');let d;try{d=calculate(b.inputDate,v.intervalDays,v.warningDays)}catch{throw new BadRequestException('Fecha de referencia inválida')}
  const previous=await this.s.db.followEvent.findFirst({where:{episodeId:e.id,ruleId:v.id,inputDate:new Date(b.inputDate),state:{not:'REEMPLAZADO'}}});if(previous)return previous;
  const f=await this.s.db.followEvent.create({data:{episodeId:e.id,ruleId:v.id,inputDate:new Date(b.inputDate),clinicalDate:new Date(d.clinicalDate),noticeDate:new Date(d.noticeDate)}});await this.s.audit(u.id,'CALCULATE','FollowEvent',f.id);return f}
 @Get('follow-up') async events(@Req() r:Request){await this.auth(r,[O]);const events=await this.s.db.followEvent.findMany({include:{episode:{include:{patient:{select:{id:true,name:true,identifier:true}}}},rule:true,appointments:true},orderBy:{clinicalDate:'asc'}});return events.map(e=>({...e,traffic:trafficLight(e.clinicalDate,e.rule.warningDays)}))}
 @Post('follow-up/:id/confirm') async confirm(@Req() r:Request,@Param('id') id:string){const u=await this.auth(r,[O]);const f=await this.s.db.followEvent.update({where:{id,state:'VIGENTE'},data:{state:'CONFIRMADO',confirmedBy:u.id}});await this.s.audit(u.id,'CONFIRM','FollowEvent',id);return f}
 @Post('appointments') async appointment(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(b.eventId&&!await this.s.db.followEvent.findFirst({where:{id:b.eventId,state:'CONFIRMADO',episode:{patientId:b.patientId}}}))throw new BadRequestException('Evento sin confirmar o de otra paciente');const a=await this.s.db.appointment.create({data:{patientId:b.patientId,eventId:b.eventId,date:new Date(b.date),authorId:u.id}});await this.s.audit(u.id,'CREATE','Appointment',a.id);return a}
 @Post('recommendations') async recommend(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const a=await this.s.db.recommendation.create({data:{consultationId:b.consultationId,text:this.s.required(b.text),authorizedBy:b.authorize?u.id:null,authorizedAt:b.authorize?new Date():null}});await this.s.audit(u.id,'CREATE','Recommendation',a.id);return a}
 @Post('contacts') async contact(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O,N]);if(!b.verified||!b.consent)throw new BadRequestException('Verificación y consentimiento requeridos');const c=await this.s.db.telegramContact.create({data:{patientId:b.patientId,telegramId:this.s.required(b.telegramId),verifiedAt:new Date(),verifiedBy:u.id,active:true}});await this.s.db.consent.create({data:{patientId:b.patientId,purpose:this.s.required(b.purpose),recordedBy:u.id}});await this.s.audit(u.id,'VERIFY','TelegramContact',c.id);return c}
 @Post('messages') async message(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!['RECOMENDACION','RECORDATORIO'].includes(b.purpose))throw new BadRequestException('Propósito inválido');const c=await this.s.db.telegramContact.findFirst({where:{patientId:b.patientId,active:true,verifiedAt:{not:null}}});const consent=await this.s.db.consent.findFirst({where:{patientId:b.patientId,purpose:b.purpose,revokedAt:null}});if(!c||!consent)throw new BadRequestException('Contacto o consentimiento inválido');
  if(b.purpose==='RECOMENDACION'){const rec=await this.s.db.recommendation.findFirst({where:{id:b.recommendationId,authorizedBy:{not:null},consultation:{patientId:b.patientId}}});if(!rec)throw new BadRequestException('Sin autorización')}
  else {const a=await this.s.db.appointment.findFirst({where:{id:b.appointmentId,patientId:b.patientId,state:'CONFIRMADA'}});if(!a)throw new BadRequestException('Cita no confirmada')}
  const origin=b.purpose==='RECOMENDACION'?b.recommendationId:b.appointmentId;
  const key=b.purpose+':'+origin;
  const existing=await this.s.db.message.findUnique({where:{key}});if(existing)return existing;
  const content=b.purpose==='RECOMENDACION'?(await this.s.db.recommendation.findUniqueOrThrow({where:{id:origin}})).text:
   'Recordatorio de cita MATERNIA: '+(await this.s.db.appointment.findUniqueOrThrow({where:{id:origin}})).date.toISOString();
  const m=await this.s.db.message.create({data:{key,patientId:b.patientId,contactId:c.id,appointmentId:b.appointmentId,recommendationId:b.recommendationId,scheduledAt:new Date(),state:'PROGRAMADO'}});
  try{const result=await deliverTelegram(c.telegramId,content);const saved=await this.s.db.message.update({where:{id:m.id},data:{...result,sentAt:result.state==='ENVIADO'?new Date():null,attempts:1}});await this.s.audit(u.id,'SEND','Message',m.id);return saved}
  catch{await this.s.db.message.update({where:{id:m.id},data:{state:'FALLIDO',result:'Fallo de entrega',attempts:1}});await this.s.audit(u.id,'SEND_FAILED','Message',m.id);throw new BadRequestException('No se pudo entregar el mensaje')}
 }
 @Get('users') async users(@Req() r:Request){await this.auth(r,[A]);return this.s.db.user.findMany({select:{id:true,email:true,nationalId:true,name:true,role:true,active:true}})}
 @Post('users') async user(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[A]);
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
