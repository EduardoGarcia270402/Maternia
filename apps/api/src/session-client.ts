import {Injectable,ServiceUnavailableException,UnauthorizedException} from '@nestjs/common';
import {Role} from '@prisma/client';

@Injectable()
export class SessionClient {
 async user(token?:string){
  if(!token)throw new UnauthorizedException();
  const base=process.env.IDENTITY_URL||'http://localhost:3001/api/v1';
  let response:Response;
  try{
   response=await fetch(base+'/me',{headers:{cookie:'maternia='+encodeURIComponent(token)},signal:AbortSignal.timeout(4000)});
  }catch{throw new ServiceUnavailableException('Identidad no disponible')}
  if(response.status===401||response.status===403)throw new UnauthorizedException();
  if(!response.ok)throw new ServiceUnavailableException('Identidad no disponible');
  const user=await response.json() as {id:string;role:Role};
  if(!user.id||!Object.values(Role).includes(user.role))throw new UnauthorizedException();
  return user;
 }
}
