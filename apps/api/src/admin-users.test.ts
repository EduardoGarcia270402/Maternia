import test from 'node:test';
import assert from 'node:assert/strict';
import {BadRequestException} from '@nestjs/common';
import {Role} from '@prisma/client';
import {IdentityController} from './identity-routes';
import {Service} from './service';
const req={cookies:{maternia:'token'}} as any;
function fixture(){
 const s=new Service(), calls:any[]=[];
 const db={
  user:{findUnique:async()=>null,findFirst:async()=>({id:'approver'}),findUniqueOrThrow:async()=>({role:Role.OBSTETRA}),update:async(v:any)=>{calls.push(v)},create:async(v:any)=>({id:'new',...v.data}),findMany:async()=>[{id:'admin',name:'Admin'}]},
  session:{deleteMany:async(v:any)=>{calls.push(v)}},
  audit:{create:async(v:any)=>{calls.push(v)},findMany:async()=>[{userId:'admin',action:'ROLE_CHANGE'}]},
  $transaction:async(v:any[])=>Promise.all(v)
 };
 (s as any).db=db;
 s.user=async()=>({id:'admin',role:Role.ADMIN_TECNICO} as any);
 const c=new IdentityController(s);
 return {c,calls,db};
}
test('administrador cambia rol y registra auditoría',async()=>{
 const {c,calls}=fixture();
 assert.deepEqual(await c.changeRole(req,'other',{role:Role.ENFERMERIA}),{ok:true});
 assert.ok(calls.some(x=>x.data?.action==='ROLE_CHANGE'&&x.data.result.includes('ENFERMERIA')));
 assert.ok(calls.some(x=>x.where?.userId==='other'));
 await assert.rejects(()=>c.changeRole(req,'admin',{role:Role.OBSTETRA}),BadRequestException);
 await assert.rejects(()=>c.changeRole(req,'other',{role:'INVALIDO'}),BadRequestException);
});
test('historial identifica al responsable y correo detecta duplicados',async()=>{
 const {c,db}=fixture();
 assert.equal((await c.userHistory(req,'other'))[0].actor,'Admin');
 assert.deepEqual(await c.checkEmail(req,{email:'new@example.test'}),{formatValid:true,available:true,ownershipVerified:false});
 db.user.findUnique=async()=>({} as any);
 assert.equal((await c.checkEmail(req,{email:'new@example.test'})).available,false);
 await assert.rejects(()=>c.checkEmail(req,{email:'invalido'}),BadRequestException);
});
test('cuentas rechazan identidad inválida y suspensión propia',async()=>{
 const {c}=fixture();
 await assert.rejects(()=>c.user(req,{approvedBy:'12'}),BadRequestException);
 await assert.rejects(()=>c.user(req,{email:'bad',nationalId:'123'}),BadRequestException);
 await assert.rejects(()=>c.suspend(req,'admin'),BadRequestException);
});
