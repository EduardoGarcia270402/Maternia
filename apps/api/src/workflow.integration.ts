import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Service } from './service';
import { ApiController } from './routes';
import { IdentityController } from './identity-routes';
config({path:resolve(process.cwd(),'../../.env')});
process.env.TELEGRAM_MODE='simulated';
const s=new Service(), c=new ApiController(s);
const identity=new IdentityController(s);
const stamp=Date.now().toString();
const ids:{patient?:string;rule?:string;user?:string}={};
const tokens:string[]=[];
const req=(token:string)=>({cookies:{maternia:token}} as any);
after(async()=>{
 // Remove only records created by this test, in foreign-key order.
 if(ids.patient){
  const p=ids.patient;
  await s.db.message.deleteMany({where:{patientId:p}});
  await s.db.consent.deleteMany({where:{patientId:p}});
  await s.db.telegramContact.deleteMany({where:{patientId:p}});
  await s.db.appointment.deleteMany({where:{patientId:p}});
  await s.db.followEvent.deleteMany({where:{episode:{patientId:p}}});
  await s.db.recommendation.deleteMany({where:{consultation:{patientId:p}}});
  await s.db.consultation.deleteMany({where:{patientId:p}});
  await s.db.episode.deleteMany({where:{patientId:p}});
  await s.db.patient.delete({where:{id:p}});
 }
 if(ids.rule)await s.db.ruleVersion.delete({where:{id:ids.rule}});
 if(ids.user)await s.db.user.delete({where:{id:ids.user}});
 await s.db.session.deleteMany({where:{tokenHash:{in:tokens.map(t=>s.digest(t))}}});
 await s.db.$disconnect();
});
test('flujo de atención, seguimiento y comunicación por perfil',async()=>{
 const o=await s.login('obstetra@maternia.test','MaterniaDemo2026!');
 const n=await s.login('enfermeria@maternia.test','MaterniaDemo2026!');
 const a=await s.login('admin@maternia.test','MaterniaDemo2026!');
 tokens.push(o.token,n.token,a.token);
 const patient=await c.createPatient(req(n.token),{identifier:'TEST-'+stamp,name:'Paciente de prueba',initialHistory:{notes:'Demo'}});
 ids.patient=patient.id;
 await assert.rejects(()=>c.createPatient(req(n.token),{identifier:patient.identifier,name:'Duplicada'}),BadRequestException);
 await assert.rejects(()=>c.patients(req(a.token)),ForbiddenException);
 const episode=await c.episode(req(o.token),{patientId:patient.id,type:'EMBARAZO',inputs:{referenceDate:'2026-01-01'}});
 await assert.rejects(()=>c.episode(req(n.token),{}),ForbiddenException);
 const consult=await c.consult(req(o.token),{patientId:patient.id,episodeId:episode.id,date:'2026-01-01',reason:'Control de prueba'});
 const history=await c.patient(req(o.token),patient.id) as any;
 assert.equal(history.consultations[0].id,consult.id);
 const nursing=await c.patient(req(n.token),patient.id) as any;
 assert.equal(nursing.consultations,undefined);
 const rule=await c.rule(req(o.token),{code:'TEST-'+stamp,version:1,type:'EMBARAZO',intervalDays:28,warningDays:7,reminderDays:7,validFrom:'2025-01-01',approved:true});
 ids.rule=rule.id;
 const input={episodeId:episode.id,ruleId:rule.id,inputDate:'2026-01-01'};
 const event=await c.follow(req(o.token),input);
 assert.equal((await c.follow(req(o.token),input)).id,event.id);
 await c.confirm(req(o.token),event.id);
 const appointment=await c.appointment(req(o.token),{patientId:patient.id,eventId:event.id,date:'2026-01-29T10:00:00Z'});
 const recommendation=await c.recommend(req(o.token),{consultationId:consult.id,text:'Texto ficticio',authorize:true});
 await assert.rejects(()=>c.message(req(o.token),{patientId:patient.id,purpose:'RECORDATORIO',appointmentId:appointment.id}),BadRequestException);
 for(const purpose of ['RECORDATORIO','RECOMENDACION']){
  // One verified contact can hold multiple purpose-specific consents.
  if(purpose==='RECORDATORIO')await c.contact(req(n.token),{patientId:patient.id,telegramId:stamp,verified:true,consent:true,purpose});
  else await s.db.consent.create({data:{patientId:patient.id,purpose,recordedBy:n.user.id}});
  const body={patientId:patient.id,purpose,...(purpose==='RECORDATORIO'?{appointmentId:appointment.id}:{recommendationId:recommendation.id})};
  const message=await c.message(req(o.token),body);
  assert.equal(message.state,'SIMULADO');
  assert.equal((await c.message(req(o.token),body)).id,message.id);
 }
 await assert.rejects(()=>c.message(req(n.token),{}),ForbiddenException);
 assert.ok(Array.isArray(await identity.users(req(a.token))));
 assert.ok(Array.isArray(await identity.audit(req(a.token))));
});
