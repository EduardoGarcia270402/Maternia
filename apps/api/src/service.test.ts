import test from 'node:test';
import assert from 'node:assert/strict';
import {UnauthorizedException,ForbiddenException,BadRequestException} from '@nestjs/common';
import {Role} from '@prisma/client';
import {Service} from './service';

test('sesiones ausentes, vencidas e inactivas se rechazan',async()=>{
 const s=new Service();
 const db={session:{findUnique:async()=>null}} as any;
 (s as any).db=db;
 await assert.rejects(()=>s.user(),UnauthorizedException);
 await assert.rejects(()=>s.user('token'),UnauthorizedException);
 db.session.findUnique=async()=>({user:{active:false},expiresAt:new Date(Date.now()+60000)});
 await assert.rejects(()=>s.user('token'),UnauthorizedException);
 db.session.findUnique=async()=>({user:{active:true},expiresAt:new Date(0)});
 await assert.rejects(()=>s.user('token'),UnauthorizedException);
 const user={active:true,id:'demo'};
 db.session.findUnique=async()=>({user,expiresAt:new Date(Date.now()+60000)});
 assert.equal(await s.user('token'),user);
});
test('validación de campos y autorización',()=>{
 const s=new Service();
 assert.equal(s.required('  texto  '),'texto');
 for(const v of ['',null,12,'  '])assert.throws(()=>s.required(v),BadRequestException);
 assert.doesNotThrow(()=>s.requireRole(Role.OBSTETRA,[Role.OBSTETRA]));
 assert.throws(()=>s.requireRole(Role.ENFERMERIA,[Role.ADMIN_TECNICO]),ForbiddenException);
});
test('login válido crea sesión y rechaza cuentas inválidas',async()=>{
 const s=new Service(),hash=s.hash('password de prueba');
 let saved:any;
 const user={id:'demo',name:'Demo',role:Role.OBSTETRA,active:true,passwordHash:hash};
 (s as any).db={user:{findUnique:async()=>user},session:{create:async(v:any)=>{saved=v}}};
 const result=await s.login('DEMO@example.test','password de prueba');
 assert.equal(result.user.name,'Demo');
 assert.equal(saved.data.tokenHash,s.digest(result.token));
 await assert.rejects(()=>s.login('demo@example.test','incorrecta'),UnauthorizedException);
 user.active=false;
 await assert.rejects(()=>s.login('demo@example.test','password de prueba'),UnauthorizedException);
});
