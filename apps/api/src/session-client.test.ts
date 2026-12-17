import test from 'node:test';
import assert from 'node:assert/strict';
import {UnauthorizedException,ServiceUnavailableException} from '@nestjs/common';
import {Role} from '@prisma/client';
import {SessionClient} from './session-client';
test('identidad valida sesión y maneja fallos de red',async()=>{
 const client=new SessionClient(),original=globalThis.fetch;
 try{
  await assert.rejects(()=>client.user(),UnauthorizedException);
  globalThis.fetch=async()=>new Response(JSON.stringify({id:'u',role:Role.OBSTETRA}),{status:200});
  assert.equal((await client.user('token')).role,Role.OBSTETRA);
  globalThis.fetch=async()=>new Response('',{status:401});
  await assert.rejects(()=>client.user('token'),UnauthorizedException);
  globalThis.fetch=async()=>new Response('',{status:503});
  await assert.rejects(()=>client.user('token'),ServiceUnavailableException);
  globalThis.fetch=async()=>{throw Error('network')};
  await assert.rejects(()=>client.user('token'),ServiceUnavailableException);
  globalThis.fetch=async()=>new Response(JSON.stringify({id:'u',role:'INVALID'}),{status:200});
  await assert.rejects(()=>client.user('token'),UnauthorizedException);
 }finally{globalThis.fetch=original}
});
