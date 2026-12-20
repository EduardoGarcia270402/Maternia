import { Injectable, UnauthorizedException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaClient, Role } from '@prisma/client';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
@Injectable()
export class Service {
  db=new PrismaClient();
  hash(s:string){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(s,salt,64).toString('hex')}
  verify(s:string,h:string){try{const [salt,key]=h.split(':');return timingSafeEqual(scryptSync(s,salt,64),Buffer.from(key,'hex'))}catch{return false}}
  digest(s:string){return createHash('sha256').update(s).digest('hex')}
  async login(email:string,password:string){
    const u=await this.db.user.findUnique({where:{email:email.toLowerCase()}});
    if(!u?.active || !this.verify(password,u.passwordHash)) throw new UnauthorizedException();
    const token=randomBytes(32).toString('hex');
    await this.db.session.create({data:{tokenHash:this.digest(token),userId:u.id,expiresAt:new Date(Date.now()+8*3600000)}});
    return {token,user:{id:u.id,name:u.name,role:u.role}};
  }
  async user(token?:string){
    const s=token && await this.db.session.findUnique({where:{tokenHash:this.digest(token)},include:{user:true}});
    if(!s || !s.user.active || s.expiresAt<new Date()) throw new UnauthorizedException();
    return s.user;
  }
  requireRole(role:Role, allowed:Role[]){if(!allowed.includes(role)) throw new ForbiddenException()}
  audit(userId:string,action:string,entity:string,entityId?:string){return this.db.audit.create({data:{userId,action,entity,entityId,result:'OK'}})}
  required(value:unknown){if(typeof value!=='string'||!value.trim())throw new BadRequestException('Campo requerido');return value.trim()}
  uuid(value:unknown){if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))throw new BadRequestException('Selecciona un registro válido');return value}
}
