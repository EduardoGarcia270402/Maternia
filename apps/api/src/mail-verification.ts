import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { randomInt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import nodemailer from 'nodemailer';

const digest=(s:string)=>createHash('sha256').update(s).digest();
type Challenge={hash:Buffer;expires:number;attempts:number;token?:string};
@Injectable()
export class MailVerification {
 private entries=new Map<string,Challenge>();
 async send(admin:string,email:string){
  const key=admin+':'+email.toLowerCase();
  const prior=this.entries.get(key);
  if(prior && prior.expires>Date.now()+540000)throw new BadRequestException('Espera un minuto antes de solicitar otro código');
  for(const [k,v] of this.entries)if(v.expires<Date.now())this.entries.delete(k);
  if(this.entries.size>=1000)throw new ServiceUnavailableException('Demasiadas verificaciones');
  const code=String(randomInt(100000,1000000));
  try{
   const smtp=nodemailer.createTransport({host:process.env.MAILPIT_SMTP_HOST||'127.0.0.1',port:Number(process.env.MAILPIT_SMTP_PORT||1025),secure:false,connectionTimeout:4000});
   await smtp.sendMail({from:'Maternia <verificacion@maternia.local>',to:email,subject:'Maternia · Código de verificación',text:'Código de verificación: '+code+'\nVence en 10 minutos.'});
  }catch{throw new ServiceUnavailableException('Mailpit no está disponible')}
  this.entries.set(key,{hash:digest(code),expires:Date.now()+600000,attempts:0});
 }
 verify(admin:string,email:string,code:unknown){
  const entry=this.entries.get(admin+':'+email.toLowerCase());
  if(!entry||entry.expires<Date.now()||entry.attempts>=5||entry.token)throw new BadRequestException('Código vencido o no disponible');
  entry.attempts++;
  if(typeof code!=='string'||!timingSafeEqual(entry.hash,digest(code)))throw new BadRequestException('Código incorrecto');
  entry.token=randomBytes(32).toString('hex');return entry.token;
 }
 consume(admin:string,email:string,token:unknown){
  const key=admin+':'+email.toLowerCase(),entry=this.entries.get(key);
  if(!entry||entry.expires<Date.now()||!entry.token||token!==entry.token)throw new BadRequestException('Verifica el correo antes de crear la cuenta');
  this.entries.delete(key);
 }
}
