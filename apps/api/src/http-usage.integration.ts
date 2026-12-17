import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
config({path:resolve(process.cwd(),'../../.env')});
// Run explicitly against the local development API. Telegram must remain simulated.
const base=process.env.TEST_API_URL||'http://localhost:3000/api/v1';
const enabled=process.env.RUN_HTTP_USAGE_TEST==='1';
const db=new PrismaClient();
const sessions:string[]=[];
let patientId:string|undefined,ruleId:string|undefined;
async function call(path:string,method='GET',body?:unknown,cookie?:string,status=200){
 const identity=/^\/(login|logout|me|users|audit|telegram\/status)(\/|$)/.test(path);
 const identityBase=process.env.TEST_IDENTITY_URL||'http://localhost:3001/api/v1';
 const r=await fetch((identity?identityBase:base)+path,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});
 assert.equal(r.status,status,path);
 return {data:await r.json() as any,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
after(async()=>{
 if(!enabled){await db.$disconnect();return}
 for(const cookie of sessions)await fetch((process.env.TEST_IDENTITY_URL||'http://localhost:3001/api/v1')+'/logout',{method:'POST',headers:{cookie}}).catch(()=>{});
 if(patientId){
  const p=patientId;
  await db.message.deleteMany({where:{patientId:p}});
  await db.consent.deleteMany({where:{patientId:p}});
  await db.telegramContact.deleteMany({where:{patientId:p}});
  await db.appointment.deleteMany({where:{patientId:p}});
  await db.followEvent.deleteMany({where:{episode:{patientId:p}}});
  await db.recommendation.deleteMany({where:{consultation:{patientId:p}}});
  await db.consultation.deleteMany({where:{patientId:p}});
  await db.episode.deleteMany({where:{patientId:p}});
  await db.patient.delete({where:{id:p}});
 }
 if(ruleId)await db.ruleVersion.delete({where:{id:ruleId}});
 await db.$disconnect();
});
test('uso HTTP completo con tres perfiles y Telegram simulado',{skip:!enabled},async()=>{
 const login=async(email:string)=>{
  const x=await call('/login','POST',{email:email+'@maternia.test',password:'MaterniaDemo2026!'},undefined,201);
  assert.ok(x.cookie);sessions.push(x.cookie);return x.cookie;
 };
 const n=await login('enfermeria'),o=await login('obstetra'),a=await login('admin');
 assert.equal((await call('/me','GET',undefined,o)).data.name,'Jennifer Soto');
 assert.equal((await call('/telegram/status','GET',undefined,o)).data.mode,'simulated','Se requiere modo simulado');
 await call('/patients','GET',undefined,a,403);
 const stamp=Date.now().toString();
 const p=(await call('/patients','POST',{identifier:'HTTP-'+stamp,name:'Paciente ficticia HTTP',initialHistory:{notes:'Prueba'}},n,201)).data;
 patientId=p.id;
 await call('/episodes','POST',{},n,403);
 const ep=(await call('/episodes','POST',{patientId,type:'EMBARAZO',inputs:{referenceDate:'2026-01-01'}},o,201)).data;
 const co=(await call('/consultations','POST',{patientId,episodeId:ep.id,date:'2026-01-01',reason:'Control ficticio'},o,201)).data;
 const rule=(await call('/rules','POST',{code:'HTTP-'+stamp,version:1,type:'EMBARAZO',intervalDays:28,warningDays:7,reminderDays:7,validFrom:'2025-01-01',approved:true},o,201)).data;
 ruleId=rule.id;
 const event=(await call('/follow-up','POST',{episodeId:ep.id,ruleId,inputDate:'2026-01-01'},o,201)).data;
 assert.ok((await call('/follow-up','GET',undefined,o)).data.some((e:any)=>e.id===event.id&&e.traffic));
 await call('/follow-up/'+event.id+'/confirm','POST',{},o,201);
 const ap=(await call('/appointments','POST',{patientId,eventId:event.id,date:'2026-01-29T10:00:00Z'},o,201)).data;
 const rec=(await call('/recommendations','POST',{consultationId:co.id,text:'Indicación ficticia',authorize:true},o,201)).data;
 await call('/contacts','POST',{patientId,telegramId:stamp,verified:true,consent:true,purpose:'RECORDATORIO'},n,201);
 const msg=(await call('/messages','POST',{patientId,purpose:'RECORDATORIO',appointmentId:ap.id},o,201)).data;
 assert.equal(msg.state,'SIMULADO','La API debe estar en modo simulated para esta prueba');
 await call('/messages','POST',{patientId,purpose:'RECOMENDACION',recommendationId:rec.id},o,400);
 await call('/users','GET',undefined,a);
 await call('/audit','GET',undefined,a);
 await call('/patients/'+patientId,'GET',undefined,o);
});
