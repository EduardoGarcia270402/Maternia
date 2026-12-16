import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
const base=import.meta.env.VITE_API_URL||'http://localhost:3000/api/v1';
async function api(path:string,method='GET',body?:unknown){
 const r=await fetch(base+path,{method,credentials:'include',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 const data=await r.json();if(!r.ok)throw Error(typeof data.message==='string'?data.message:'Operación rechazada');return data;
}
function App(){
 const [user,U]=useState<any>(null),[page,P]=useState('Panel'),[data,D]=useState<any[]>([]),[error,E]=useState(''),[selected,S]=useState<any>(null),[query,Q]=useState('');
 useEffect(()=>{api('/me').then(U).catch(()=>{});},[]);
 const role=user?.role;
 const pages=role==='ADMIN_TECNICO'?['Usuarios','Auditoría']:role==='ENFERMERIA'?['Pacientes','Contacto']:['Panel','Pacientes','Historia','Consulta','Seguimiento','Citas','Recomendaciones','Telegram','Reglas'];
 async function load(p=page){E('');D([]);try{if(p==='Pacientes'||p==='Panel')D(await api('/patients?q='+encodeURIComponent(query)));if(p==='Seguimiento')D(await api('/follow-up'));if(p==='Reglas')D(await api('/rules'));if(p==='Usuarios')D(await api('/users'));if(p==='Auditoría')D(await api('/audit'));}catch(e){E(String(e))}}
 useEffect(()=>{if(user)void load(page)},[user,page]);
 async function submit(e:React.FormEvent<HTMLFormElement>,path:string,login=false){
  e.preventDefault();E('');const f=Object.fromEntries(new FormData(e.currentTarget));
  try{let b:any=f;for(const k of ['approved','authorize','verified','consent'])if(k in b)b[k]=b[k]==='on';for(const k of ['intervalDays','warningDays','reminderDays','version'])if(k in b)b[k]=Number(b[k]);
   if(path==='/patients')b.initialHistory={notes:b.history||''};
   if(path==='/episodes')b.inputs={referenceDate:b.referenceDate};
   const result=await api(path,'POST',b);if(login){U(result);P(result.role==='ADMIN_TECNICO'?'Usuarios':result.role==='ENFERMERIA'?'Pacientes':'Panel')}else{E('Guardado correctamente');await load();} 
  }catch(err){E(String(err))}
 }
 const field=(name:string,label:string,type='text',value='')=><label>{label}<input name={name} type={type} defaultValue={value} required={type!=='checkbox'&&name!=='notes'&&name!=='history'}/></label>;
 const select=(name:string,label:string,opts:string[])=><label>{label}<select name={name}>{opts.map(x=><option key={x}>{x}</option>)}</select></label>;
 const form=(title:string,path:string,children:React.ReactNode)=><section><h2>{title}</h2><form onSubmit={e=>void submit(e,path)}>{children}<button>Guardar</button></form></section>;
 if(!user)return <main className="login"><aside><h1>MATERNIA</h1><h2>Consultorio de obstetricia</h2><p>Historia clínica y seguimiento del personal autorizado.</p></aside><section><h1>Iniciar sesión</h1><form onSubmit={e=>void submit(e,'/login',true)}>{field('email','Correo','email')}{field('password','Contraseña','password')}<button>Entrar</button></form><p role="status">{error}</p></section></main>;
 return <div className="layout"><nav><h1>MATERNIA</h1><p>{user.name}</p>{pages.map(p=><button className={page===p?'active':''} key={p} onClick={()=>{P(p);E('')}}>{p}</button>)}<button onClick={()=>void api('/logout','POST').then(()=>{U(null);P('Panel')})}>Cerrar sesión</button></nav>
 <main><h1>{page}</h1><p>Prototipo académico · datos ficticios</p><p role="status">{error}</p>
 {(page==='Panel'||page==='Pacientes')&&<><section><h2>Buscar paciente</h2><input value={query} onChange={e=>Q(e.target.value)} placeholder="Código o nombre"/><button onClick={()=>void load()}>Buscar</button>{data.map(p=><article key={p.id}>{p.name} · {p.identifier} <button onClick={()=>{S(p);P('Historia')}} disabled={role==='ENFERMERIA'}>Abrir</button><small>{p.id}</small></article>)}</section>{page==='Pacientes'&&form('Historia inicial','/patients',<>{field('identifier','Identificador ficticio')}{field('name','Etiqueta')}{field('history','Antecedentes')}</>)}</>}
 {page==='Historia'&&<section><h2>{selected?.name||'Seleccione una paciente en Pacientes'}</h2>{selected&&<button onClick={()=>void api('/patients/'+selected.id).then(S).catch(e=>E(String(e)))}>Recuperar historia</button>}<pre>{selected?JSON.stringify(selected,null,2):''}</pre></section>}
 {page==='Consulta'&&<>{form('Crear episodio','/episodes',<>{field('patientId','ID paciente','text',selected?.id)}{select('type','Tipo',['EMBARAZO','PLANIFICACION'])}{field('referenceDate','Fecha de referencia','date')}</>)}{form('Consulta subsecuente','/consultations',<>{field('patientId','ID paciente','text',selected?.id)}{field('episodeId','ID episodio')}{field('date','Fecha','date')}{field('reason','Motivo')}{field('notes','Observaciones')}</>)}</>}
 {page==='Seguimiento'&&<>{form('Calcular evento','/follow-up',<>{field('episodeId','ID episodio')}{field('ruleId','ID regla')}{field('inputDate','Fecha de referencia','date')}</>)}{data.map(x=><article key={x.id}>{x.clinicalDate} · {x.state}<small>{x.id}</small><button onClick={()=>void api('/follow-up/'+x.id+'/confirm','POST').then(()=>load()).catch(e=>E(String(e)))}>Confirmar</button></article>)}</>}
 {page==='Reglas'&&<>{form('Aprobar regla de demostración','/rules',<>{field('code','Código')}{field('version','Versión','number','1')}{select('type','Proceso',['EMBARAZO','PLANIFICACION'])}{field('method','Método opcional')}{field('intervalDays','Intervalo días','number')}{field('warningDays','Aviso días','number')}{field('reminderDays','Antelación días','number')}{field('validFrom','Vigente desde','date')}{field('approved','Confirmo aprobación','checkbox')}</>)}<pre>{JSON.stringify(data,null,2)}</pre></>}
 {page==='Citas'&&form('Cita acordada','/appointments',<>{field('patientId','ID paciente','text',selected?.id)}{field('eventId','ID evento')}{field('date','Fecha y hora','datetime-local')}</>)}
 {page==='Recomendaciones'&&form('Registrar recomendación','/recommendations',<>{field('consultationId','ID consulta')}{field('text','Texto')}{field('authorize','Autorizar Telegram','checkbox')}</>)}
 {(page==='Contacto'||page==='Telegram')&&form('Verificar contacto y consentimiento','/contacts',<>{field('patientId','ID paciente')}{field('telegramId','ID Telegram ficticio')}{select('purpose','Propósito',['RECORDATORIO','RECOMENDACION'])}{field('verified','Contacto verificado','checkbox')}{field('consent','Consentimiento registrado','checkbox')}</>)}
 {page==='Telegram'&&form('Simular envío','/messages',<>{field('patientId','ID paciente')}{field('key','Clave única')}{select('purpose','Propósito',['RECORDATORIO','RECOMENDACION'])}{field('appointmentId','ID cita para recordatorio')}{field('recommendationId','ID recomendación si corresponde')}</>)}
 {page==='Usuarios'&&<>{form('Crear cuenta aprobada','/users',<>{field('email','Correo','email')}{field('name','Nombre')}{field('password','Contraseña','password')}{select('role','Rol',['OBSTETRA','ENFERMERIA','ADMIN_TECNICO'])}{field('approvedBy','ID obstetra aprobadora')}</>)}{data.map(x=><article key={x.id}>{x.name} · {x.role} · {x.active?'Activa':'Suspendida'}<small>{x.id}</small><button onClick={()=>void api('/users/'+x.id,'PATCH').then(()=>load()).catch(e=>E(String(e)))}>Suspender</button></article>)}</>}
 {page==='Auditoría'&&<pre>{JSON.stringify(data,null,2)}</pre>}
 </main></div>
}
createRoot(document.getElementById('root')!).render(<App/>);
