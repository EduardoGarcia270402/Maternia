import React, { useEffect, useState } from 'react';
import { formatClinicalDate } from './access';

type Api = (path:string, method?:string, body?:unknown) => Promise<any>;
type Props = { page:string; patients:any[]; api:Api; initialPatient?:string; refresh:()=>void; notify:(s:string, error?:boolean)=>void };
const typeName=(t:string)=>t==='EMBARAZO'?'Embarazo':'Planificación';
const episodeLabel=(e:any)=>typeName(e.type)+(e.inputs?.method?' · '+e.inputs.method:'')+' · '+formatClinicalDate(e.inputs?.referenceDate||e.createdAt);
const ruleLabel=(r:any)=>typeName(r.type)+(r.method?' · '+r.method:'')+' · v'+r.version+' · '+r.intervalDays+' días';
function Picker({label,value,options,change,disabled=false}:{label:string;value:string;options:{value:string;label:string}[];change:(s:string)=>void;disabled?:boolean}){
 return <label className="field"><span>{label} <em>*</em></span><select required value={value} disabled={disabled} onChange={e=>change(e.target.value)}>
  <option value="">Seleccionar {label.toLowerCase()}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
}
export function ClinicalFlow({page,patients,api,initialPatient='',refresh,notify}:Props){
 const [patient,P]=useState(initialPatient),[detail,D]=useState<any>(null),[events,E]=useState<any[]>([]),[rules,R]=useState<any[]>([]);
 const [episode,EP]=useState(''),[rule,RU]=useState(''),[event,EV]=useState(''),[consultation,C]=useState(''),[origin,OR]=useState('');
 const [type,T]=useState('EMBARAZO'),[method,M]=useState(''),[customMethod,CM]=useState(''),[purpose,PU]=useState('RECORDATORIO');
 const [reference,RF]=useState(''),[chat,CH]=useState(''),[chats,CHS]=useState<any[]>([]),[mode,MODE]=useState(''),[busy,B]=useState(false),[loading,L]=useState(false);
 const [revision,V]=useState(0);
 const isContact=page==='Contacto';
 useEffect(()=>{
  if(isContact||page==='Telegram')api('/telegram/chats').then(x=>{CHS(x.chats);MODE(x.mode)}).catch(e=>notify(String(e),true));
 },[page,api,notify,isContact]);
 useEffect(()=>{
  let live=true;D(null);E([]);R([]);EP('');RU('');EV('');C('');OR('');RF('');
  if(!patient||isContact){L(false);return}
  L(true);
  Promise.all([api('/patients/'+patient),api('/follow-up'),api('/rules')]).then(([p,e,r])=>{
   if(live){D(p);E(e.filter((x:any)=>x.episode?.patientId===patient));R(r)}
  }).catch(e=>{if(live)notify(String(e),true)}).finally(()=>{if(live)L(false)});
  return ()=>{live=false};
 },[patient,page,revision,api,notify,isContact]);
 const selected=detail?.episodes?.find((x:any)=>x.id===episode);
 const compatible=rules.filter(r=>r.approvedBy&&r.type===selected?.type&&(r.type!=='PLANIFICACION'||r.method===selected?.inputs?.method)&&r.validFrom.slice(0,10)<=reference);
 const pickPatient=<Picker label="Paciente" value={patient} change={v=>{P(v);CH('')}} options={patients.map(p=>({value:p.id,label:p.name+' · '+p.identifier}))}/>;
 const pickEpisode=<Picker label="Episodio" value={episode} disabled={!detail} change={v=>{EP(v);RU('');const ep=detail?.episodes?.find((x:any)=>x.id===v);RF(ep?.inputs?.referenceDate?.slice(0,10)||'')}} options={(detail?.episodes||[]).filter((x:any)=>x.active).map((x:any)=>({value:x.id,label:episodeLabel(x)}))}/>;
 const field=(name:string,label:string,kind='text',value?:string,change?:(v:string)=>void,required=true)=><label className="field"><span>{label}{required&&<em> *</em>}</span><input name={name} type={kind} required={required} {...(value===undefined?{}:{value,onChange:(e:React.ChangeEvent<HTMLInputElement>)=>change?.(e.target.value)})}/></label>;
 const check=(name:string,label:string)=><label className="check-field"><input name={name} type="checkbox" required/><span>{label}</span></label>;
 const form=(title:string,path:string,children:React.ReactNode,build:(b:Record<string,any>)=>any)=> <section className="card"><div className="card-heading"><div><h2>{title}</h2></div></div>
  <form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const b=Object.fromEntries(new FormData(form));B(true);
   try{const result=await api(path,'POST',build(b));notify(result?.state==='SIMULADO'?'Recordatorio simulado correctamente.':'Registro guardado correctamente.');form.reset();V(v=>v+1);RU('');EV('');C('');OR('');CH('');refresh()}catch(err){notify(String(err),true)}finally{B(false)}
  }}><div className="form-grid">{children}</div><div className="form-actions"><button className="primary" disabled={busy||loading||!patient}>Guardar registro</button></div></form></section>;
 const eventOptions=events.filter(x=>x.state==='CONFIRMADO').map(x=>({value:x.id,label:episodeLabel(x.episode)+' · '+formatClinicalDate(x.clinicalDate)}));
 const consultationOptions=(detail?.consultations||[]).map((x:any)=>({value:x.id,label:x.reason+' · '+formatClinicalDate(x.date)}));
 return <div className="stack">
  {page==='Telegram'&&mode==='live'&&<section className="card">
   <h2>Probar notificación real</h2>
   <p>Abre el bot en Telegram y envía /start. Actualiza los chats, selecciona tu chat privado y confirma la prueba.</p>
   <form onSubmit={async e=>{e.preventDefault();B(true);try{
    await api('/telegram/test','POST',{chatId:chat,confirmed:true});notify('Telegram confirmó la entrega de la prueba.');
   }catch(err){notify(String(err),true)}finally{B(false)}}}>
    <div className="form-grid"><Picker label="Tu chat privado" value={chat} change={CH} options={chats.map(x=>({value:x.id,label:x.label}))}/>
     <button type="button" className="secondary" onClick={()=>api('/telegram/chats').then(x=>CHS(x.chats)).catch(e=>notify(String(e),true))}>Actualizar chats</button>
     {check('testConfirmed','Confirmo que este chat es mío')}
    </div><div className="form-actions"><button className="primary" disabled={busy||!chat}>Enviarme prueba</button></div>
   </form>
  </section>}
  <section className="card"><h2>Selecciona la paciente</h2><p>Los registros relacionados se muestran automáticamente por nombre y fecha.</p><div className="form-grid">{pickPatient}</div>{loading&&<p role="status">Cargando registros…</p>}</section>
  {page==='Consulta'&&<>
   {form('Crear episodio','/episodes',<>
    <Picker label="Tipo de episodio" value={type} change={v=>{T(v);M('')}} options={[{value:'EMBARAZO',label:'Embarazo'},{value:'PLANIFICACION',label:'Planificación familiar'}]}/>
    {field('referenceDate','Fecha de referencia','date')}
    {type==='PLANIFICACION'&&<Picker label="Método" value={method} change={M} options={['Mensual','Trimestral','Otro'].map(x=>({value:x,label:x}))}/>}
    {type==='PLANIFICACION'&&method==='Otro'&&field('customMethod','Nombre del método','text',customMethod,CM)}
   </>,b=>({patientId:patient,type,inputs:{referenceDate:b.referenceDate,...(type==='PLANIFICACION'?{method:method==='Otro'?customMethod:method}:{})}}))}
   {form('Consulta subsecuente','/consultations',<>{pickEpisode}{field('date','Fecha','date')}{field('reason','Motivo')}{field('notes','Observaciones','text',undefined,undefined,false)}</>,b=>({...b,patientId:patient,episodeId:episode}))}
  </>}
  {page==='Seguimiento'&&form('Calcular próximo control','/follow-up',<>
   {pickEpisode}{field('inputDate','Fecha de referencia','date',reference, v=>{RF(v);RU('')})}
   <Picker label="Regla aprobada" value={rule} change={RU} disabled={!selected||!reference} options={compatible.map(r=>({value:r.id,label:ruleLabel(r)}))}/>
   {selected&&reference&&!compatible.length&&<p>Sin reglas aprobadas compatibles. Revísalas en Configuración → Reglas.</p>}
  </>,()=>({episodeId:episode,ruleId:rule,inputDate:reference}))}
  {page==='Citas'&&form('Confirmar cita acordada','/appointments',<>
   <Picker label="Control confirmado" value={event} change={EV} options={eventOptions}/>{field('date','Fecha y hora','datetime-local')}
  </>,b=>({patientId:patient,eventId:event,date:b.date}))}
  {page==='Recomendaciones'&&form('Nueva recomendación','/recommendations',<>
   <Picker label="Consulta" value={consultation} change={C} options={consultationOptions}/>{field('text','Texto de la recomendación')}{check('authorize','Autorizo comunicarla por Telegram')}
  </>,b=>({consultationId:consultation,text:b.text,authorize:b.authorize==='on'}))}
  {(isContact||page==='Telegram')&&<>
   {form('Vincular contacto y consentimiento','/contacts',<>
    {!mode?<p>Consultando configuración de Telegram…</p>:mode==='live'?<><p>Pide a la paciente que abra el bot y envíe /start. Verifica su identidad antes de seleccionar su chat.</p>
     <Picker label="Chat privado" value={chat} change={CH} options={chats.map(x=>({value:x.id,label:x.label}))}/>
     <button type="button" className="secondary" onClick={()=>api('/telegram/chats').then(x=>CHS(x.chats)).catch(e=>notify(String(e),true))}>Actualizar chats</button></>:<p>Modo de demostración. Se generará un contacto ficticio.</p>}
    <Picker label="Propósito" value={purpose} change={PU} options={[{value:'RECORDATORIO',label:'Recordatorios'},{value:'RECOMENDACION',label:'Recomendaciones'}]}/>
    {check('verified','Verifiqué la identidad y el contacto')}{check('consent','Registré el consentimiento para este propósito')}
   </>,()=>{if(!mode||mode==='live'&&!chat)throw Error('Selecciona un chat verificado');return {patientId:patient,telegramId:mode==='live'?chat:String(1000000000+Number.parseInt(patient.replace(/-/g,'').slice(0,8),16)),purpose,verified:true,consent:true}})}
   {page==='Telegram'&&<section className="card"><p>Para enviar, revisa el destinatario y el contenido. En modo simulado no se envían mensajes reales.</p>
    <form onSubmit={async e=>{e.preventDefault();B(true);try{const x=await api('/messages','POST',{patientId:patient,purpose,...(purpose==='RECORDATORIO'?{appointmentId:origin}:{recommendationId:origin})});notify(x.state==='SIMULADO'?'Recordatorio simulado correctamente.':'Telegram confirmó el envío.')}catch(err){notify(String(err),true)}finally{B(false)}}}>
     <div className="form-grid"><Picker label="Tipo de mensaje" value={purpose} change={v=>{PU(v);OR('')}} options={[{value:'RECORDATORIO',label:'Recordatorio'},{value:'RECOMENDACION',label:'Recomendación'}]}/>
      <Picker label={purpose==='RECORDATORIO'?'Cita':'Recomendación'} value={origin} change={OR} options={purpose==='RECORDATORIO'?(detail?.appointments||[]).filter((x:any)=>x.state==='CONFIRMADA').map((x:any)=>({value:x.id,label:formatClinicalDate(x.date)})):(detail?.consultations||[]).flatMap((c:any)=>(c.recommendations||[]).filter((r:any)=>r.authorizedBy).map((r:any)=>({value:r.id,label:r.text})))}/>
      {check('review','Revisé el destinatario y el contenido')}
     </div><div className="form-actions"><button className="primary" disabled={busy||!patient||!origin}>Enviar mensaje</button></div>
    </form></section>}
  </>}
 </div>
}
