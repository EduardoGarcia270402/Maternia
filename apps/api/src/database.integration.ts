import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { resolve } from 'node:path';
config({path:resolve(process.cwd(),'../../.env')});
const db=new PrismaClient();
after(async()=>{await db.$disconnect()});
test('database and demo accounts are available',async()=>{
 await db.$queryRaw`SELECT 1`;
 const users=await db.user.findMany({where:{email:{in:['obstetra@maternia.test','enfermeria@maternia.test','admin@maternia.test']}}});
 assert.equal(new Set(users.map(u=>u.role)).size,3);
 assert.ok(users.every(u=>u.active));
});
