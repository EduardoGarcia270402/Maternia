import test from 'node:test';
import assert from 'node:assert/strict';
import {BadRequestException} from '@nestjs/common';
import {createHash} from 'node:crypto';
import {MailVerification} from './mail-verification';

test('código limitado, token vinculado al administrador y consumo único',()=>{
 const mail=new MailVerification();
 const entries=(mail as any).entries as Map<string,any>;
 const hash=createHash('sha256').update('123456').digest();
 entries.set('admin:a@example.test',{hash,expires:Date.now()+60000,attempts:0});
 assert.throws(()=>mail.verify('admin','a@example.test','000000'),BadRequestException);
 const token=mail.verify('admin','A@example.test','123456');
 assert.throws(()=>mail.verify('admin','a@example.test','123456'),BadRequestException);
 assert.throws(()=>mail.consume('other','a@example.test',token),BadRequestException);
 mail.consume('admin','a@example.test',token);
 assert.throws(()=>mail.consume('admin','a@example.test',token),BadRequestException);
});
test('desafíos vencidos o agotados se rechazan',()=>{
 const mail=new MailVerification(),entries=(mail as any).entries as Map<string,any>;
 entries.set('a:b@example.test',{hash:Buffer.alloc(32),expires:Date.now()-1,attempts:0});
 assert.throws(()=>mail.verify('a','b@example.test','123456'),BadRequestException);
 entries.set('a:b@example.test',{hash:Buffer.alloc(32),expires:Date.now()+60000,attempts:5});
 assert.throws(()=>mail.verify('a','b@example.test','123456'),BadRequestException);
});
