import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { UnauthorizedException } from '@nestjs/common';
import { Service } from './service';
config({path:resolve(process.cwd(),'../../.env')});
const s=new Service();
const tokens:string[]=[];
after(async()=>{await s.db.session.deleteMany({where:{tokenHash:{in:tokens.map(t=>s.digest(t))}}});await s.db.$disconnect()});
for(const [email,role] of [['obstetra','OBSTETRA'],['enfermeria','ENFERMERIA'],['admin','ADMIN_TECNICO']]){
 test('sesión real '+role,async()=>{
  const login=await s.login(email+'@maternia.test','MaterniaDemo2026!');tokens.push(login.token);
  assert.equal((await s.user(login.token)).role,role);
  await assert.rejects(()=>s.login(email+'@maternia.test','incorrecta'),UnauthorizedException);
  await s.db.session.deleteMany({where:{tokenHash:s.digest(login.token)}});
  await assert.rejects(()=>s.user(login.token),UnauthorizedException);
 });
}
test('token ausente o inválido',async()=>{
 await assert.rejects(()=>s.user(),UnauthorizedException);
 await assert.rejects(()=>s.user('invalid'),UnauthorizedException);
});
