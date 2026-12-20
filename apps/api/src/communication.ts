export type Traffic = 'VERDE' | 'AMARILLO' | 'ROJO';
export function trafficLight(clinicalDate:Date, warningDays:number, today=new Date()):Traffic {
  const day=(d:Date)=>Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
  const days=(day(clinicalDate)-day(today))/86400000;
  return days<0?'ROJO':days<=warningDays?'AMARILLO':'VERDE';
}
export function validPhoto(value:unknown):value is string {
  if(typeof value!=='string'||value.length>700000)return false;
  const match=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!match)return false;
  const bytes=Buffer.from(match[2],'base64');
  return match[1]==='png' ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
}
export async function deliverTelegram(chatId:string,text:string, mode=process.env.TELEGRAM_MODE, token=process.env.TELEGRAM_BOT_TOKEN) {
  if(mode!=='live')return {state:'SIMULADO' as const,result:'Simulación local'};
  if(!token)throw new Error('Bot de Telegram no configurado');
  const response=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chatId,text}),signal:AbortSignal.timeout(10000)
  });
  const result:any=await response.json();
  if(!response.ok||!result.ok)throw new Error('Telegram rechazó el envío');
  return {state:'ENVIADO' as const,result:'Telegram confirmó el envío'};
}
export async function telegramStatus(token=process.env.TELEGRAM_BOT_TOKEN) {
  if(!token)return {configured:false,connected:false};
  try{
    const r=await fetch('https://api.telegram.org/bot'+token+'/getMe',{signal:AbortSignal.timeout(8000)});
    const data:any=await r.json();
    return {configured:true,connected:r.ok&&data.ok===true,username:r.ok&&data.ok?data.result.username:undefined};
  }catch{return {configured:true,connected:false}}
}
export async function telegramChats(token=process.env.TELEGRAM_BOT_TOKEN) {
  if(!token)throw new Error('Bot sin configurar');
  const response=await fetch('https://api.telegram.org/bot'+token+'/getUpdates',{signal:AbortSignal.timeout(8000)});
  const data:any=await response.json();
  if(!response.ok||!data.ok||!Array.isArray(data.result))throw new Error('No se pudieron consultar los chats');
  const chats=new Map<string,{id:string;label:string}>();
  for(const update of data.result){
    const chat=update.message?.chat;
    if(chat?.type==='private')chats.set(String(chat.id),{id:String(chat.id),label:[chat.first_name,chat.last_name,chat.username?'@'+chat.username:''].filter(Boolean).join(' ')||'Chat privado'});
  }
  return [...chats.values()];
}
