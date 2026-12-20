// Envía únicamente cuando se indica --send. Requiere /start en ambos chats.
const identity=process.env.IDENTITY_URL||'http://localhost:3001/api/v1';
const clinical=process.env.CLINICAL_URL||'http://localhost:3000/api/v1';
const login=await fetch(identity+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'obstetra@maternia.test',password:process.env.DEMO_PASSWORD||'MaterniaDemo2026!'})});
if(!login.ok)throw Error('Inicio de sesión fallido');
const cookie=login.headers.get('set-cookie')?.split(';')[0];if(!cookie)throw Error('Sesión ausente');
const headers={cookie,'Content-Type':'application/json'};
try{
 const r=await fetch(clinical+'/telegram/chats',{headers});if(!r.ok)throw Error('No se pudieron consultar chats');
 const {chats,mode}=await r.json();if(mode!=='live')throw Error('Se requiere Telegram real');
 console.log(chats.map((c,i)=>({opcion:i+1,nombre:c.label})));
 const indexes=(process.env.TEST_CHAT_OPTIONS||'').split(',').filter(Boolean).map(Number);
 if(process.argv.includes('--send')){
  if(indexes.length!==2||new Set(indexes).size!==2||indexes.some(i=>!Number.isInteger(i)||i<1||i>chats.length))throw Error('Indica dos opciones verificadas en TEST_CHAT_OPTIONS, por ejemplo 1,2.');
  for(const i of indexes){
   const sent=await fetch(clinical+'/telegram/test',{method:'POST',headers,body:JSON.stringify({chatId:chats[i-1].id,confirmed:true})});
   if(!sent.ok)throw Error('Falló el envío a opción '+i);
   console.log('Opción',i,(await sent.json()).state);
  }
 }
}finally{await fetch(identity+'/logout',{method:'POST',headers}).catch(()=>{});}
