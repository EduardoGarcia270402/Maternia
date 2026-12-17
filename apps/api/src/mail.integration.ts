import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {MailVerification} from './mail-verification';

test('SMTP Mailpit entrega código y permite una sola verificación', {skip:process.env.RUN_MAILPIT_TEST!=='1'},async()=>{
 const email=randomUUID()+'@example.test', mail=new MailVerification();
 await mail.send('test-admin',email);
 const base=process.env.MAILPIT_URL||'http://localhost:8025';
 const listing=await (await fetch(base+'/api/v1/messages')).json() as any;
 const msg=listing.messages.find((m:any)=>m.To?.some((t:any)=>t.Address===email));
 assert.ok(msg,'Mensaje recibido en Mailpit');
 const detail=await (await fetch(base+'/api/v1/message/'+msg.ID)).json() as any;
 const code=String(detail.Text).match(/\b\d{6}\b/)?.[0];
 assert.ok(code);
 assert.throws(()=>mail.verify('test-admin',email,'000000'));
 const token=mail.verify('test-admin',email,code);
 mail.consume('test-admin',email,token);
 assert.throws(()=>mail.consume('test-admin',email,token));
});
