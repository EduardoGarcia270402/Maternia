import { Controller, Get, Post, Body, Req, Query, Param, BadRequestException, Inject, Optional } from '@nestjs/common';
import { Request } from 'express';
import { Role, EpisodeType } from '@prisma/client';
import { Service } from './service';
import { SessionClient } from './session-client';
import { calculate } from './dates';
import { trafficLight, validPhoto, deliverTelegram, telegramChats } from './communication';
const O=Role.OBSTETRA,N=Role.ENFERMERIA;
@Controller()
export class ApiController {
 constructor(@Inject(Service) private s:Service,@Optional() @Inject(SessionClient) private sessions?:SessionClient){}
 async auth(req:Request,roles:Role[]){const u=this.sessions?await this.sessions.user(req.cookies?.maternia):await this.s.user(req.cookies?.maternia);this.s.requireRole(u.role,roles);return u}
 @Get('health') health(){return {ok:true,service:'clinical'}}
 @Get('telegram/chats') async chats(@Req() r:Request){
  await this.auth(r,[O,N]);const token=process.env.TELEGRAM_BOT_TOKEN;
  if(process.env.TELEGRAM_MODE!=='live')return {mode:'simulated',chats:[]};
  try{
   if(!token)throw new Error();
   return {mode:'live',chats:await telegramChats(token)};
  }catch{throw new BadRequestException('No se pudieron consultar los chats del bot');}
 }
 @Post('telegram/test') async testTelegram(@Req() r:Request,@Body() b:any){
  const u=await this.auth(r,[O]);if(process.env.TELEGRAM_MODE!=='live'||b.confirmed!==true)throw new BadRequestException('Activa el modo real y confirma el destinatario');
  try{
   const chats=await telegramChats();if(!chats.some(c=>c.id===b.chatId))throw new Error();
   const result=await deliverTelegram(b.chatId,'MATERNIA: prueba de conexión correcta. Ya puedes recibir recordatorios.','live');
   await this.s.audit(u.id,'TEST_SEND','Telegram',undefined);return result;
  }catch{throw new BadRequestException('No se pudo enviar la prueba. Envía /start al bot y actualiza los chats.');}
 }
 @Get('patients') async patients(@Req() r:Request,@Query('q') q=''){await this.auth(r,[O,N]);return this.s.db.patient.findMany({where:{OR:[{name:{contains:q,mode:'insensitive'}},{identifier:{contains:q,mode:'insensitive'}}]},take:100})}
 @Post('patients') async createPatient(@Req() r:Request,@Body() b:any){
  const u=await this.auth(r,[N,O]);const identifier=this.s.required(b.identifier);
  if(await this.s.db.patient.findUnique({where:{identifier}}))throw new BadRequestException('Identificador existente');
  if(b.photo&&!validPhoto(b.photo))throw new BadRequestException('Foto PNG o JPEG inválida o demasiado grande');
  const p=await this.s.db.patient.create({data:{identifier,name:this.s.required(b.name),initialHistory:{notes:typeof b.initialHistory?.notes==='string'?b.initialHistory.notes:'',...(b.photo?{photo:b.photo}:{})},createdBy:u.id}});
  await this.s.audit(u.id,'CREATE','Patient',p.id);return p;
 }
 @Get('patients/:id') async patient(@Req() r:Request,@Param('id') id:string){const u=await this.auth(r,[O,N]);if(u.role===N)return this.s.db.patient.findUniqueOrThrow({where:{id:this.s.uuid(id)}});return this.s.db.patient.findUniqueOrThrow({where:{id:this.s.uuid(id)},include:{episodes:true,consultations:{include:{recommendations:true},orderBy:{date:'desc'}},appointments:true,contacts:true,consents:true}})}
 @Post('episodes') async episode(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!Object.values(EpisodeType).includes(b.type)||b.type===EpisodeType.PLANIFICACION&&!b.inputs?.method)throw new BadRequestException('Seleccione el método de planificación');const e=await this.s.db.episode.create({data:{patientId:this.s.uuid(b.patientId),type:b.type,inputs:b.inputs||{}}});await this.s.audit(u.id,'CREATE','Episode',e.id);return e}
 @Post('consultations') async consult(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const e=await this.s.db.episode.findFirstOrThrow({where:{id:this.s.uuid(b.episodeId),patientId:this.s.uuid(b.patientId),active:true}});
  const c=await this.s.db.consultation.create({data:{patientId:this.s.uuid(b.patientId),episodeId:e.id,date:new Date(b.date),reason:this.s.required(b.reason),notes:b.notes||'',authorId:u.id}});await this.s.audit(u.id,'CREATE','Consultation',c.id);return c}
 @Get('rules') async rules(@Req() r:Request){await this.auth(r,[O]);return this.s.db.ruleVersion.findMany({orderBy:[{code:'asc'},{version:'desc'}]})}
 @Post('rules/:id/approve') async approveRule(@Req() r:Request,@Param('id') id:string,@Body() b:any){
  const u=await this.auth(r,[O]);if(b.approved!==true)throw new BadRequestException('Confirme la revisión de la regla');
  const rule=await this.s.db.ruleVersion.findUnique({where:{id:this.s.uuid(id)}});
  if(!rule||rule.approvedBy)throw new BadRequestException('Regla inexistente o ya aprobada');
  const result=await this.s.db.ruleVersion.update({where:{id},data:{approvedBy:u.id}});
  await this.s.audit(u.id,'APPROVE','RuleVersion',id);return result;
 }
 @Post('rules') async rule(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!Object.values(EpisodeType).includes(b.type)||!Number.isInteger(b.version)||b.version<1||!/^\d{4}-\d{2}-\d{2}$/.test(b.validFrom)||Number.isNaN(Date.parse(b.validFrom))||b.type===EpisodeType.PLANIFICACION&&!b.method?.trim()||!Number.isInteger(b.intervalDays)||b.intervalDays<1||!Number.isInteger(b.warningDays)||b.warningDays<0||!Number.isInteger(b.reminderDays)||b.reminderDays<0||b.approved!==true)throw new BadRequestException('Regla incompleta o sin aprobación');
  const v=await this.s.db.ruleVersion.create({data:{code:this.s.required(b.code),version:b.version,type:b.type,method:b.method,intervalDays:b.intervalDays,warningDays:b.warningDays,reminderDays:b.reminderDays,validFrom:new Date(b.validFrom),approvedBy:u.id}});await this.s.audit(u.id,'APPROVE','RuleVersion',v.id);return v}
 @Post('follow-up') async follow(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const e=await this.s.db.episode.findUniqueOrThrow({where:{id:this.s.uuid(b.episodeId)}});const v=await this.s.db.ruleVersion.findUniqueOrThrow({where:{id:this.s.uuid(b.ruleId)}});if(!e.active||!v.approvedBy||v.type!==e.type||v.validFrom>new Date(b.inputDate)||e.type===EpisodeType.PLANIFICACION&&(!v.method||v.method!==(e.inputs as any)?.method))throw new BadRequestException('Regla no vigente o incompatible');let d;try{d=calculate(b.inputDate,v.intervalDays,v.warningDays)}catch{throw new BadRequestException('Fecha de referencia inválida')}
  const previous=await this.s.db.followEvent.findFirst({where:{episodeId:e.id,ruleId:v.id,inputDate:new Date(b.inputDate),state:{not:'REEMPLAZADO'}}});if(previous)return previous;
  const f=await this.s.db.followEvent.create({data:{episodeId:e.id,ruleId:v.id,inputDate:new Date(b.inputDate),clinicalDate:new Date(d.clinicalDate),noticeDate:new Date(d.noticeDate)}});await this.s.audit(u.id,'CALCULATE','FollowEvent',f.id);return f}
 @Get('follow-up') async events(@Req() r:Request){await this.auth(r,[O]);const events=await this.s.db.followEvent.findMany({include:{episode:{include:{patient:{select:{id:true,name:true,identifier:true}}}},rule:true,appointments:true},orderBy:{clinicalDate:'asc'}});return events.map(e=>({...e,traffic:trafficLight(e.clinicalDate,e.rule.warningDays)}))}
 @Post('follow-up/:id/confirm') async confirm(@Req() r:Request,@Param('id') id:string){const u=await this.auth(r,[O]);const f=await this.s.db.followEvent.update({where:{id:this.s.uuid(id),state:'VIGENTE'},data:{state:'CONFIRMADO',confirmedBy:u.id}});await this.s.audit(u.id,'CONFIRM','FollowEvent',id);return f}
 @Post('appointments') async appointment(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(b.eventId&&!await this.s.db.followEvent.findFirst({where:{id:this.s.uuid(b.eventId),state:'CONFIRMADO',episode:{patientId:this.s.uuid(b.patientId)}}}))throw new BadRequestException('Evento sin confirmar o de otra paciente');const a=await this.s.db.appointment.create({data:{patientId:this.s.uuid(b.patientId),eventId:b.eventId,date:new Date(b.date),authorId:u.id}});await this.s.audit(u.id,'CREATE','Appointment',a.id);return a}
 @Post('recommendations') async recommend(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);const a=await this.s.db.recommendation.create({data:{consultationId:this.s.uuid(b.consultationId),text:this.s.required(b.text),authorizedBy:b.authorize?u.id:null,authorizedAt:b.authorize?new Date():null}});await this.s.audit(u.id,'CREATE','Recommendation',a.id);return a}
 @Post('contacts') async contact(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O,N]);if(b.verified!==true||b.consent!==true||!['RECORDATORIO','RECOMENDACION'].includes(b.purpose))throw new BadRequestException('Verificación y consentimiento requeridos');
  const telegramId=this.s.required(b.telegramId);if(!/^-?\d+$/.test(telegramId))throw new BadRequestException('Contacto Telegram inválido');
  if(process.env.TELEGRAM_MODE==='live'){
   try{if(!(await telegramChats()).some(chat=>chat.id===telegramId))throw new Error();}
   catch{throw new BadRequestException('Selecciona un chat privado que haya iniciado el bot.');}
  }
  const existing=await this.s.db.telegramContact.findUnique({where:{telegramId}});
  if(existing&&existing.patientId!==b.patientId)throw new BadRequestException('Contacto asociado a otra paciente');
  const c=await this.s.db.$transaction(async tx=>{
   const changed=await tx.telegramContact.updateMany({where:{patientId:this.s.uuid(b.patientId),telegramId:{not:telegramId},active:true},data:{active:false}});
   if(changed.count||!existing||!existing.active)await tx.consent.updateMany({where:{patientId:this.s.uuid(b.patientId),revokedAt:null},data:{revokedAt:new Date()}});
   const contact=await tx.telegramContact.upsert({where:{telegramId},update:{active:true,verifiedAt:new Date(),verifiedBy:u.id},create:{patientId:this.s.uuid(b.patientId),telegramId,verifiedAt:new Date(),verifiedBy:u.id,active:true}});
   if(!await tx.consent.findFirst({where:{patientId:this.s.uuid(b.patientId),purpose:b.purpose,revokedAt:null}}))await tx.consent.create({data:{patientId:this.s.uuid(b.patientId),purpose:b.purpose,recordedBy:u.id}});
   return contact;
  });await this.s.audit(u.id,'VERIFY','TelegramContact',c.id);return c}
 @Post('messages') async message(@Req() r:Request,@Body() b:any){const u=await this.auth(r,[O]);if(!['RECOMENDACION','RECORDATORIO'].includes(b.purpose))throw new BadRequestException('Propósito inválido');const c=await this.s.db.telegramContact.findFirst({where:{patientId:this.s.uuid(b.patientId),active:true,verifiedAt:{not:null}}});const consent=await this.s.db.consent.findFirst({where:{patientId:this.s.uuid(b.patientId),purpose:b.purpose,revokedAt:null}});if(!c||!consent)throw new BadRequestException('Contacto o consentimiento inválido');
  if(b.purpose==='RECOMENDACION'){const rec=await this.s.db.recommendation.findFirst({where:{id:this.s.uuid(b.recommendationId),authorizedBy:{not:null},consultation:{patientId:this.s.uuid(b.patientId)}}});if(!rec)throw new BadRequestException('Sin autorización')}
  else {const a=await this.s.db.appointment.findFirst({where:{id:this.s.uuid(b.appointmentId),patientId:this.s.uuid(b.patientId),state:'CONFIRMADA'}});if(!a)throw new BadRequestException('Cita no confirmada')}
  const origin=b.purpose==='RECOMENDACION'?b.recommendationId:b.appointmentId;
  const key=b.purpose+':'+origin;
  const existing=await this.s.db.message.findUnique({where:{key}});if(existing)return existing;
  const content=b.purpose==='RECOMENDACION'?(await this.s.db.recommendation.findUniqueOrThrow({where:{id:origin}})).text:
   'Recordatorio de cita MATERNIA: '+(await this.s.db.appointment.findUniqueOrThrow({where:{id:origin}})).date.toISOString();
  const m=await this.s.db.message.create({data:{key,patientId:this.s.uuid(b.patientId),contactId:c.id,appointmentId:b.appointmentId,recommendationId:b.recommendationId,scheduledAt:new Date(),state:'PROGRAMADO'}});
  try{const result=await deliverTelegram(c.telegramId,content);const saved=await this.s.db.message.update({where:{id:m.id},data:{...result,sentAt:result.state==='ENVIADO'?new Date():null,attempts:1}});await this.s.audit(u.id,'SEND','Message',m.id);return saved}
  catch{await this.s.db.message.update({where:{id:m.id},data:{state:'FALLIDO',result:'Fallo de entrega',attempts:1}});await this.s.audit(u.id,'SEND_FAILED','Message',m.id);throw new BadRequestException('No se pudo entregar el mensaje')}
 }
}
