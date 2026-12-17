import test from 'node:test';
import assert from 'node:assert/strict';
import { Role } from '@prisma/client';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ApiController } from './routes';
import { IdentityController } from './identity-routes';
import { Service } from './service';

const roles=[Role.OBSTETRA,Role.ENFERMERIA,Role.ADMIN_TECNICO];
// Every protected controller operation must reject disallowed roles before touching data.
const matrix:Record<string,Role[]>={
 telegram:[roles[0],roles[2]],patients:[roles[0],roles[1]],createPatient:[roles[0],roles[1]],
 patient:[roles[0],roles[1]],episode:[roles[0]],consult:[roles[0]],rules:[roles[0]],rule:[roles[0]],
 follow:[roles[0]],events:[roles[0]],confirm:[roles[0]],appointment:[roles[0]],recommend:[roles[0]],
 contact:[roles[0],roles[1]],message:[roles[0]],users:[roles[2]],user:[roles[2]],suspend:[roles[2]],audit:[roles[2]],
 changeRole:[roles[2]],userHistory:[roles[2]],checkEmail:[roles[2]],emailChallenge:[roles[2]],verifyEmail:[roles[2]]
};
for(const [operation,allowed] of Object.entries(matrix)){
 for(const role of roles){
  test(operation+' / '+role,async()=>{
   const service=new Service();
   service.user=async()=>({id:'test',role} as any);
   const controller:any=['telegram','users','user','suspend','audit','changeRole','userHistory','checkEmail','emailChallenge','verifyEmail'].includes(operation)?new IdentityController(service):new ApiController(service);
   // Stop immediately after authorization to avoid side effects on storage.
   const reached=new Error('authorized');
   const original=controller.auth.bind(controller);
   controller.auth=async(...args:any[])=>{await original(...args);throw reached};
   const fn=(controller as any)[operation].bind(controller);
   await assert.rejects(()=>fn({cookies:{maternia:'test'}}, {}, {}),e=>allowed.includes(role)?e===reached:e instanceof ForbiddenException);
   await service.db.$disconnect();
  });
 }
 test(operation+' / sin sesión',async()=>{
  const service=new Service();service.user=async()=>{throw new UnauthorizedException()};
  const controller:any=['telegram','users','user','suspend','audit','changeRole','userHistory','checkEmail','emailChallenge','verifyEmail'].includes(operation)?new IdentityController(service):new ApiController(service);
  await assert.rejects(()=>(controller as any)[operation]({cookies:{}},{},{}),UnauthorizedException);
  await service.db.$disconnect();
 });
}
test('credenciales y hash',async()=>{
 const s=new Service();const hash=s.hash('clave de prueba');
 assert.equal(s.verify('clave de prueba',hash),true);
 assert.equal(s.verify('otra clave',hash),false);
 assert.equal(s.verify('clave','hash inválido'),false);
 await s.db.$disconnect();
});
test('me requiere sesión y devuelve identidad sin secretos',async()=>{
 const s=new Service();const c=new IdentityController(s);
 s.user=async()=>{throw new UnauthorizedException()};
 await assert.rejects(()=>c.me({cookies:{}} as any),UnauthorizedException);
 s.user=async()=>({id:'id',name:'Demo',role:Role.OBSTETRA,passwordHash:'secret'} as any);
 assert.deepEqual(await c.me({cookies:{}} as any),{id:'id',name:'Demo',role:Role.OBSTETRA});
 await s.db.$disconnect();
});
