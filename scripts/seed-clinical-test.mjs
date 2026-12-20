// Datos académicos vía API. Nunca envía mensajes.
const clinical=process.env.CLINICAL_URL||'http://localhost:3000/api/v1';
const identity=process.env.IDENTITY_URL||'http://localhost:3001/api/v1';
if(process.env.NODE_ENV==='production')throw Error('Solo para desarrollo');
async function login(email){
 const r=await fetch(identity+'/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:process.env.DEMO_PASSWORD||'MaterniaDemo2026!'})});
 if(!r.ok)throw Error('No se pudo iniciar sesión');
 return r.headers.get('set-cookie')?.split(';')[0]||(()=>{throw Error('Sesión ausente')})();
}
async function call(path,cookie,body){
 const r=await fetch(clinical+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:body?JSON.stringify(body):undefined});
 const data=await r.json();if(!r.ok)throw Error(path+': '+JSON.stringify(data.message));return data;
}
const nurse=await login('enfermeria@maternia.test'), doctor=await login('obstetra@maternia.test');
try{
 const rules=await call('/rules',doctor);
 const definitions=[
  {code:'TEST-EMB',type:'EMBARAZO',intervalDays:28},
  {code:'TEST-PF-MENSUAL',type:'PLANIFICACION',method:'Mensual',intervalDays:30}
 ];
 const approved=[];
 for(const d of definitions){
  let rule=rules.find(r=>r.code===d.code&&r.version===1);
  if(!rule&&process.argv.includes('--approve-demo'))rule=await call('/rules',doctor,{...d,version:1,warningDays:7,reminderDays:7,validFrom:'2020-01-01',approved:true});
  if(rule?.approvedBy)approved.push(rule);
 }
 if(approved.length!==2)throw Error('Ejecuta con --approve-demo para crear reglas sintéticas aprobadas exclusivamente para pruebas.');
 const day=offset=>{const d=new Date();d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)};
 for(const [i,offset] of [-3,4,15].entries()){
  const identifier='TEST-FLUJO-'+(i+1);
  const existing=await call('/patients?q='+encodeURIComponent(identifier),nurse);
  if(existing.some(p=>p.identifier===identifier)){console.log(identifier,'ya existe; se conserva');continue}
  const patient=await call('/patients',nurse,{identifier,name:'Paciente ficticia '+(i+1),initialHistory:{notes:'Historia inicial académica'}});
  const rule=approved[i===1?1:0];
  const episode=await call('/episodes',doctor,{patientId:patient.id,type:rule.type,inputs:{referenceDate:day(offset-rule.intervalDays),...(rule.method?{method:rule.method}:{})}});
  const consultation=await call('/consultations',doctor,{patientId:patient.id,episodeId:episode.id,date:day(offset-rule.intervalDays),reason:'Consulta académica'});
  const event=await call('/follow-up',doctor,{episodeId:episode.id,ruleId:rule.id,inputDate:day(offset-rule.intervalDays)});
  await call('/follow-up/'+event.id+'/confirm',doctor,{});
  await call('/appointments',doctor,{patientId:patient.id,eventId:event.id,date:day(offset)+'T10:00:00Z'});
  await call('/recommendations',doctor,{consultationId:consultation.id,text:'Mensaje ficticio de prueba. Consulta con tu profesional.',authorize:true});
  console.log(identifier,'control',day(offset),offset<0?'vencido':offset<=7?'próximo':'al día');
 }
}finally{
 for(const cookie of [nurse,doctor])await fetch(identity+'/logout',{method:'POST',headers:{cookie}}).catch(()=>{});
}
