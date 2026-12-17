import { config } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaClient, Role } from '@prisma/client';
import { Service } from '../src/service';
const db=new PrismaClient(), s=new Service();
config({path:resolve(process.cwd(),'../../.env')});
async function seed(){
 if(process.env.NODE_ENV==='production') throw new Error('Seed solo para desarrollo');
 for(const [email,name,role] of [['obstetra@maternia.test','Jennifer Soto',Role.OBSTETRA],['enfermeria@maternia.test','Enfermería demo',Role.ENFERMERIA],['admin@maternia.test','Administrador demo',Role.ADMIN_TECNICO]] as const){
  await db.user.upsert({where:{email},update:{},create:{email,name,role,active:true,passwordHash:s.hash('MaterniaDemo2026!')}});
 }
}
seed().finally(async()=>{await db.$disconnect();await s.db.$disconnect()});
