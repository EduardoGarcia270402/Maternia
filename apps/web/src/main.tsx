import React, { useEffect, useState, useId } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, LayoutDashboard, UsersRound, FolderHeart, ClipboardPlus, CalendarDays, CalendarCheck, MessageCircle, SlidersHorizontal, ShieldCheck, ScrollText, LogOut, Search, ArrowRight, Plus, HeartPulse, Stethoscope, UserRound, LockKeyhole, Eye, EyeOff, CheckCircle2, AlertCircle, Menu, X, ChevronRight, FileText, Clock3, Send, BookOpen, UserRoundPlus, type LucideIcon } from 'lucide-react';
import '@fontsource-variable/plus-jakarta-sans';
import './style.css';
import { LoginScreen } from './LoginScreen';

const base = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';
async function api(path:string, method='GET', body?:unknown) {
  const r = await fetch(base+path,{method,credentials:'include',headers:{'Content-Type':'application/json'},body:body ? JSON.stringify(body) : undefined});
  const data = await r.json();
  if (!r.ok) throw Error(typeof data.message==='string' ? data.message : 'No se pudo completar la operación');
  return data;
}
const nav:Record<string,{icon:LucideIcon; title:string; description:string; group:string}> = {
  Panel:{icon:LayoutDashboard,title:'Panel principal',description:'Resumen operativo del consultorio y acceso rápido a la atención.',group:'Espacio de trabajo'},
  Pacientes:{icon:UsersRound,title:'Pacientes',description:'Consulta y registra fichas del consultorio.',group:'Atención clínica'},
  Historia:{icon:FolderHeart,title:'Historia clínica',description:'Consulta los antecedentes y el registro de atención.',group:'Atención clínica'},
  Consulta:{icon:ClipboardPlus,title:'Registrar consulta',description:'Registra episodios y consultas de seguimiento.',group:'Atención clínica'},
  Seguimiento:{icon:CalendarCheck,title:'Seguimiento',description:'Revisa las fechas calculadas y confirma eventos.',group:'Gestión asistencial'},
  Citas:{icon:CalendarDays,title:'Citas',description:'Registra una cita acordada con la paciente.',group:'Gestión asistencial'},
  Recomendaciones:{icon:BookOpen,title:'Recomendaciones',description:'Registra recomendaciones autorizadas por el personal clínico.',group:'Gestión asistencial'},
  Telegram:{icon:Send,title:'Telegram',description:'Gestiona consentimientos y simulaciones de envío.',group:'Gestión asistencial'},
  Contacto:{icon:MessageCircle,title:'Contacto y consentimiento',description:'Verifica el contacto y registra el consentimiento.',group:'Gestión asistencial'},
  Reglas:{icon:SlidersHorizontal,title:'Reglas',description:'Configura versiones de las reglas de seguimiento.',group:'Configuración'},
  Usuarios:{icon:UserRoundPlus,title:'Usuarios y roles',description:'Administra las cuentas autorizadas del consultorio.',group:'Configuración'},
  Auditoría:{icon:ScrollText,title:'Auditoría',description:'Revisa los registros de actividad del sistema.',group:'Configuración'}
};
const roleNames:Record<string,string>={OBSTETRA:'Obstetra',ENFERMERIA:'Enfermería',ADMIN_TECNICO:'Administrador técnico'};
const prettyDate=(v:string)=>v ? new Date(v).toLocaleDateString('es-EC',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}) : '—';
function Brand(){return <div className="brand"><span className="brand-mark"><Activity size={25} strokeWidth={2.3}/></span><span><strong>Maternia</strong><small>CLÍNICA OBSTÉTRICA</small></span></div>}
function Field({name,label,type='text',value='',optional=false}:{name:string;label:string;type?:string;value?:string;optional?:boolean}){
  const [visible,V]=useState(false);
  return <label className={type==='checkbox'?'check-field':'field'}>{type==='checkbox' ? <><input type="checkbox" name={name}/><span>{label}</span></> : <><span>{label}{!optional&&<em> *</em>}</span><span className="input-wrap"><input name={name} type={type==='password'&&visible?'text':type} defaultValue={value} required={!optional}/>{type==='password'&&<button type="button" className="reveal" aria-label={visible?'Ocultar contraseña':'Mostrar contraseña'} onClick={()=>V(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>}</span></>}</label>
}
function Select({name,label,options}:{name:string;label:string;options:string[]}){
  return <Choice name={name} label={label} options={options.map(x=>({value:x,label:x==='PLANIFICACION'?'Planificación':x==='EMBARAZO'?'Embarazo':x}))}/>;
}
function Choice({name,label,options,initial=''}:{name:string;label:string;options:{value:string;label:string}[];initial?:string}){
  const labelId=useId();
  const [value,V]=useState(initial||options[0]?.value||''),[open,O]=useState(false);
  const title=()=>options.find(x=>x.value===value)?.label||'Seleccionar';
  return <div className="field select-field" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))O(false)}}>
    <span id={labelId}>{label} <em>*</em></span><input type="hidden" name={name} value={value}/>
    <button type="button" className="select-trigger" aria-labelledby={labelId} aria-haspopup="listbox" aria-expanded={open}
      onClick={()=>O(!open)} onKeyDown={e=>{if(e.key==='Escape')O(false);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();O(true);const i=options.findIndex(x=>x.value===value);V(options[(i+(e.key==='ArrowDown'?1:options.length-1))%options.length].value)}}}>
      {title()} <span aria-hidden="true">⌄</span></button>
    {open&&<div className="select-options" role="listbox" aria-labelledby={labelId}>{options.map(x=><button type="button" role="option" aria-selected={value===x.value} key={x.value} onClick={()=>{V(x.value);O(false)}}>{x.label}</button>)}</div>}
  </div>
}
function Card({title,icon:Icon,children,subtitle}:{title:string;icon:LucideIcon;children:React.ReactNode;subtitle?:string}){return <section className="card"><div className="card-heading"><span className="icon-box"><Icon size={20}/></span><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div></div>{children}</section>}
function Portrait({patient,size=39}:{patient:any;size?:number}){
  const photo=patient?.initialHistory?.photo;
  return <span className="avatar portrait" style={{width:size,height:size}}>{photo?<img src={photo} alt={'Foto de '+patient.name}/>:<UserRound size={Math.round(size*.48)}/>}</span>
}
function PhotoField({change}:{change:(s:string)=>void}){
  const [preview,V]=useState(''),[error,F]=useState('');
  const input=React.useRef<HTMLInputElement>(null),[filename,Name]=useState('');
  async function read(file?:File){
    V('');change('');F('');Name(file?.name||'');if(!file)return;
    if(!['image/jpeg','image/png'].includes(file.type)||file.size>5000000){F('Seleccione PNG o JPEG de hasta 5 MB.');return}
    try{const bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas');const scale=Math.min(1,320/Math.max(bitmap.width,bitmap.height));canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();const data=canvas.toDataURL('image/jpeg',.8);V(data);change(data)}catch{F('No se pudo leer la imagen.')}
  }
  return <div className="field photo-field"><span>Foto de identificación (opcional)</span>
    <input ref={input} className="visually-hidden" type="file" accept="image/png,image/jpeg" onChange={e=>void read(e.target.files?.[0])}/>
    <button type="button" className="upload-button" onClick={()=>input.current?.click()}><Plus size={18}/> {filename?'Cambiar imagen':'Seleccionar imagen'}</button>
    <small>{filename||'PNG o JPEG · máximo 5 MB'}</small>{preview&&<img className="photo-preview" src={preview} alt="Vista previa"/>}{error&&<small role="alert">{error}</small>}</div>
}
function AdminUsers({items,refresh}:{items:any[];refresh:()=>void}){
 const [history,H]=useState<any[]>([]),[selected,S]=useState(''),[status,T]=useState(''),[role,R]=useState<Record<string,string>>({});
 async function show(id:string){try{H(await api('/users/'+id+'/history'));S(id);T('')}catch(e){T(String(e))}}
 async function change(id:string,current:string){
  if(!role[id]||role[id]===current)return;
  try{await api('/users/'+id+'/role','PATCH',{role:role[id]});T('Rol actualizado. Las sesiones anteriores fueron revocadas.');refresh();await show(id)}catch(e){T(String(e))}
 }
 return <Card title="Cuentas del consultorio" icon={UsersRound}>
  {status&&<p role="status">{status}</p>}
  {items.map(x=><div className="list-row admin-row" key={x.id}><span className="avatar">{x.name.charAt(0)}</span><div className="grow"><strong>{x.name}</strong><small>{x.email} · {roleNames[x.role]}</small><small>Cédula · {x.nationalId||'Pendiente'}</small></div>
    <label className="field">Rol<select value={role[x.id]||x.role} onChange={e=>R({...role,[x.id]:e.target.value})}>{Object.entries(roleNames).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <button className="secondary" disabled={!role[x.id]||role[x.id]===x.role} onClick={()=>void change(x.id,x.role)}>Cambiar rol</button>
    <button className="secondary" onClick={()=>void show(x.id)}>Historial</button>
    {x.active&&<button className="secondary" onClick={()=>void api('/users/'+x.id,'PATCH').then(refresh).catch(e=>T(String(e)))}>Suspender</button>}</div>)}
  {selected&&<div className="user-history"><h3>Historial · {items.find(x=>x.id===selected)?.name}</h3>{history.length?history.map(h=><div className="list-row" key={h.id}><div><strong>{h.action}</strong><small>{prettyDate(h.createdAt)} · {h.result} · Por {h.actor}</small></div></div>):<p>Sin cambios registrados.</p>}</div>}
 </Card>
}
function EmailVerification(){
 const [email,E]=useState(''),[code,C]=useState(''),[token,T]=useState(''),[sent,S]=useState(false),[status,M]=useState(''),[busy,B]=useState(false);
 async function request(){
  B(true);try{await api('/users/email-challenge','POST',{email});S(true);M('Código enviado a Mailpit. Abre su bandeja para consultarlo.')}catch(e){M(String(e))}finally{B(false)}
 }
 async function verify(){
  B(true);try{const r=await api('/users/verify-email','POST',{email,code});T(r.token);M('Correo verificado.')}catch(e){M(String(e))}finally{B(false)}
 }
 return <><label className="field"><span>Correo <em>*</em></span><input name="email" type="email" required value={email} onChange={e=>{E(e.target.value);T('');S(false);C('');M('')}}/></label>
  <div className="field"><span>Verificación del correo</span><button type="button" className="secondary" disabled={busy||!email||!!token} onClick={()=>void request()}>Enviar código a Mailpit</button></div>
  {sent&&!token&&<><label className="field">Código de verificación<input value={code} inputMode="numeric" maxLength={6} onChange={e=>C(e.target.value)}/></label><button type="button" className="secondary" disabled={busy||code.length!==6} onClick={()=>void verify()}>Verificar código</button></>}
  <input type="hidden" name="verificationToken" value={token}/>{status&&<small role="status">{status}</small>}
 </>;
}
function App(){
  const [user,U]=useState<any>(null),[page,P]=useState('Panel'),[items,D]=useState<any[]>([]),[patients,T]=useState<any[]>([]),[selected,S]=useState<any>(null),[detail,H]=useState<any>(null),[query,Q]=useState(''),[notice,N]=useState(''),[bad,B]=useState(false),[menu,M]=useState(false),[busy,L]=useState(false),[photo,F]=useState('');
  const [telegram,G]=useState<any>(null);
  const [formVersion,resetForms]=useState(0);
  async function checkTelegram(){try{G(await api('/telegram/status'))}catch(e){message(String(e),true)}}
  useEffect(()=>{api('/me').then(u=>{P(u.role==='ADMIN_TECNICO'?'Usuarios':u.role==='ENFERMERIA'?'Pacientes':'Panel');U(u)}).catch(()=>{});},[]);
  const pages=user?.role==='ADMIN_TECNICO'?['Usuarios','Auditoría']:user?.role==='ENFERMERIA'?['Pacientes','Contacto']:['Panel','Pacientes','Historia','Consulta','Seguimiento','Citas','Recomendaciones','Telegram','Reglas'];
  function message(s:string,error=false){N(s);B(error)}
  function go(p:string){P(p);M(false);N('');Q('')}
  async function load(p=page,q=''){
    try{
      if(user?.role!=='ADMIN_TECNICO') T(await api('/patients?q='+encodeURIComponent(q)));
      const endpoint:Record<string,string>={Seguimiento:'/follow-up',Reglas:'/rules',Usuarios:'/users',Auditoría:'/audit'};
      D(p==='Panel'?await api('/follow-up'):endpoint[p]?await api(endpoint[p]):[]);
    }catch(e){message(String(e),true)}
  }
  useEffect(()=>{if(user)void load(page)},[user,page]);
  useEffect(()=>{if(user&&page==='Telegram')void checkTelegram()},[user,page]);
  async function openPatient(p:any){try{S(p);H(await api('/patients/'+p.id));go('Historia')}catch(e){message(String(e),true)}}
  async function submit(e:React.FormEvent<HTMLFormElement>,path:string,login=false){
    e.preventDefault(); const form=e.currentTarget; const b:any=Object.fromEntries(new FormData(form));
    if('patientId' in b&&!b.patientId){message('Selecciona una paciente para continuar.',true);return}
    for(const k of ['approved','authorize','verified','consent']) if(k in b||form.elements.namedItem(k)) b[k]=b[k]==='on';
    for(const k of ['intervalDays','warningDays','reminderDays','version']) if(k in b)b[k]=Number(b[k]);
    if(path==='/patients'){b.initialHistory={notes:b.history||''};b.photo=photo}
    if(path==='/episodes')b.inputs={referenceDate:b.referenceDate,method:b.method};
    if(path==='/appointments'&&!b.eventId)delete b.eventId;
    if(path==='/messages'){if(!b.appointmentId)delete b.appointmentId;if(!b.recommendationId)delete b.recommendationId}
    L(true);N('');
    try{const result=await api(path,'POST',b);
      if(login){U(result);P(result.role==='ADMIN_TECNICO'?'Usuarios':result.role==='ENFERMERIA'?'Pacientes':'Panel')}
      else{message('Registro guardado correctamente.');form.reset();resetForms(v=>v+1);if(path==='/patients')F('');await load();if(selected)H(await api('/patients/'+selected.id))}
    }catch(err){message(String(err),true)}finally{L(false)}
  }
  const f=(name:string,label:string,type='text',value='',optional=false)=><Field key={name} {...{name,label,type,value,optional}}/>;
  const patientSelect=()=> <Choice name="patientId" label="Paciente" initial={selected?.id||''} options={[{value:'',label:'Seleccionar paciente'},...patients.map(p=>({value:p.id,label:p.name+' · '+p.identifier}))]}/>;
  const form=(title:string,icon:LucideIcon,path:string,children:React.ReactNode)=><Card title={title} icon={icon}><form key={formVersion} onSubmit={e=>void submit(e,path)}><div className="form-grid">{children}</div><div className="form-actions"><button className="primary" disabled={busy}><CheckCircle2 size={17}/> Guardar registro</button></div></form></Card>;
  const toast=notice&&<div className={'notice '+(bad?'danger':'success')} role="status">{bad?<AlertCircle size={19}/>:<CheckCircle2 size={19}/>}<span>{notice}</span><button aria-label="Cerrar aviso" onClick={()=>N('')}><X size={16}/></button></div>;
  if(!user)return <LoginScreen onSubmit={e=>void submit(e,'/login',true)} notice={toast} busy={busy}/>;
  const meta=nav[page]||nav.Panel;
  const groups=[...new Set(pages.map(p=>nav[p].group))];
  const logout=async()=>{try{await api('/logout','POST');U(null);S(null);H(null);D([]);T([]);N('')}catch(e){message(String(e),true)}};
  return <div className="shell">{menu&&<button className="scrim" aria-label="Cerrar menú" onClick={()=>M(false)}/>}
    <aside className={'sidebar '+(menu?'show':'')}><Brand/><div className="clinic-label"><span className="live-dot"/> Espacio clínico</div><nav aria-label="Navegación principal">{groups.map(g=><div className="nav-group" key={g}><div className="nav-label">{g}</div>{pages.filter(p=>nav[p].group===g).map(p=>{const Icon=nav[p].icon;return <button key={p} className={page===p?'nav-item selected':'nav-item'} onClick={()=>go(p)}><Icon size={19}/><span>{nav[p].title}</span>{page===p&&<ChevronRight className="nav-arrow" size={15}/>}</button>})}</div>)}</nav>
    <div className="sidebar-bottom"><div className="avatar">{user.name.charAt(0)}</div><div className="identity"><strong>{user.name}</strong><small>{roleNames[user.role]||user.role}</small></div><button className="icon-button" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={()=>void logout()}><LogOut size={18}/></button></div></aside>
    <div className="workspace"><header className="topbar"><button className="mobile-menu icon-button" aria-label="Abrir menú" onClick={()=>M(true)}><Menu size={22}/></button><div className="crumb"><span>Maternia</span><ChevronRight size={14}/><strong>{meta.title}</strong></div><div className="top-right"><span className="secure"><ShieldCheck size={16}/> Acceso profesional</span><span className="avatar small">{user.name.charAt(0)}</span></div></header>
    <main><div className="page-heading"><div><span className="eyebrow">{meta.group}</span><h1>{meta.title}</h1><p>{meta.description}</p></div>{page==='Panel'&&<button className="primary" onClick={()=>go('Pacientes')}><UsersRound size={18}/> Ver pacientes</button>}</div>
    {toast}
    {page==='Panel'&&<><div className="welcome"><div><span className="eyebrow light">CONSULTORIO MATERNIA</span><h2>Tu espacio de atención</h2><p>Accede a las fichas y continúa el seguimiento de tus pacientes.</p><button onClick={()=>go('Consulta')}>Registrar consulta <ArrowRight size={16}/></button></div><div className="welcome-art" aria-hidden="true"><HeartPulse size={68} strokeWidth={1.2}/></div></div>
      <div className="metrics">{[{label:'Fichas visibles',value:patients.length,icon:UsersRound},{label:'Eventos vigentes',value:items.filter(x=>x.state==='VIGENTE').length,icon:CalendarDays},{label:'Eventos confirmados',value:items.filter(x=>x.state==='CONFIRMADO').length,icon:CalendarCheck}].map(({label,value,icon:Icon})=><div className="metric" key={label}><span className="icon-box"><Icon size={20}/></span><div><small>{label}</small><strong>{value}</strong></div></div>)}</div>
      <div className="section-title"><h2>Accesos rápidos</h2><span>Atención diaria</span></div><div className="quick-grid">{['Pacientes','Consulta','Seguimiento'].map(p=>{const Icon=nav[p].icon;return <button className="quick-card" key={p} onClick={()=>go(p)}><span className="icon-box"><Icon size={21}/></span><strong>{nav[p].title}</strong><small>{nav[p].description}</small><ArrowRight className="quick-arrow" size={18}/></button>})}</div>
      <Card title="Fichas del consultorio" icon={UsersRound} subtitle="Pacientes disponibles en la búsqueda actual"><PatientList patients={patients} open={openPatient}/></Card></>}
    {page==='Pacientes'&&<div className="columns"><Card title="Directorio de pacientes" icon={UsersRound}><form className="search" onSubmit={e=>{e.preventDefault();void load(page,query)}}><Search size={18}/><input aria-label="Buscar pacientes" placeholder="Buscar por nombre o código" value={query} onChange={e=>Q(e.target.value)}/><button className="secondary">Buscar</button></form><PatientList patients={patients} open={openPatient} nursing={user.role==='ENFERMERIA'}/></Card>
      {form('Nueva paciente',UserRoundPlus,'/patients',<>{f('identifier','Código ficticio')}{f('name','Etiqueta de paciente')}{f('history','Antecedentes iniciales','text','',true)}<PhotoField change={F}/></>)}</div>}
    {page==='Historia'&&(!detail?<Card title="Selecciona una ficha" icon={FolderHeart}><p>Abre una paciente desde el directorio para consultar su historia.</p><button className="primary" onClick={()=>go('Pacientes')}>Ir a pacientes <ArrowRight size={16}/></button></Card>:<div className="columns"><Card title={detail.name} icon={UserRound} subtitle={'Código '+detail.identifier}><Portrait patient={detail} size={80}/><h3>Antecedentes</h3><p>{detail.initialHistory?.notes||'Sin notas iniciales registradas.'}</p>{user.role==='OBSTETRA'&&<button className="primary" onClick={()=>go('Consulta')}><Plus size={17}/> Nueva consulta</button>}</Card><Card title="Línea de tiempo" icon={Clock3}>{detail.consultations?.length?detail.consultations.map((c:any)=><div className="list-row" key={c.id}><span className="dot"/><div><strong>{c.reason}</strong><small>{prettyDate(c.date)} · {c.notes||'Sin observaciones'}</small><small className="mono">{c.id}</small></div></div>):<p>Aún no hay consultas registradas.</p>}</Card></div>)}
    {page==='Consulta'&&<div className="stack">{form('Crear episodio',FolderHeart,'/episodes',<>{patientSelect()}<Select name="type" label="Tipo de episodio" options={['EMBARAZO','PLANIFICACION']}/>{f('referenceDate','Fecha de referencia','date')}{f('method','Método (requerido en planificación)','text','',true)}</>)}{form('Consulta subsecuente',ClipboardPlus,'/consultations',<>{patientSelect()}{f('episodeId','ID del episodio')}{f('date','Fecha','date')}{f('reason','Motivo')}{f('notes','Observaciones','text','',true)}</>)}</div>}
    {page==='Seguimiento'&&<div className="stack"><Card title="Semáforo de seguimiento" icon={CalendarCheck} subtitle="Los colores indican fechas, nunca gravedad clínica."><div className="traffic-legend"><span className="traffic VERDE">Al día</span><span className="traffic AMARILLO">Próximo</span><span className="traffic ROJO">Vencido</span></div>{items.length?items.map(x=><div className="list-row" key={x.id}><span className={'traffic '+x.traffic}>{x.traffic}</span><div className="grow"><strong>{x.episode?.patient?.name} · {prettyDate(x.clinicalDate)}</strong><small>{x.episode?.type} · {x.rule?.code} v{x.rule?.version} · {x.state}</small></div>{x.state==='VIGENTE'&&<button className="secondary" onClick={()=>void api('/follow-up/'+x.id+'/confirm','POST').then(()=>load()).catch(e=>message(String(e),true))}>Confirmar</button>}</div>):<p>No hay eventos registrados.</p>}</Card>
      {form('Calcular evento',CalendarDays,'/follow-up',<>{f('episodeId','ID del episodio')}{f('ruleId','ID de la regla')}{f('inputDate','Fecha de referencia','date')}</>)}</div>}
    {page==='Reglas'&&<div className="stack"><Card title="Versiones registradas" icon={SlidersHorizontal}>{items.length?items.map(x=><div className="list-row" key={x.id}><div><strong>{x.code} · v{x.version}</strong><small>{x.type} · {x.intervalDays} días de intervalo</small><small className="mono">{x.id}</small></div></div>):<p>Sin reglas registradas.</p>}</Card>
      {form('Aprobar regla',SlidersHorizontal,'/rules',<>{f('code','Código')}{f('version','Versión','number','1')}<Select name="type" label="Proceso" options={['EMBARAZO','PLANIFICACION']}/>{f('method','Método','text','',true)}{f('intervalDays','Intervalo en días','number')}{f('warningDays','Aviso en días','number')}{f('reminderDays','Antelación en días','number')}{f('validFrom','Vigente desde','date')}{f('approved','Confirmo aprobación','checkbox')}</>)}</div>}
    {page==='Citas'&&form('Cita acordada',CalendarDays,'/appointments',<>{patientSelect()}{f('eventId','ID del evento','text','',true)}{f('date','Fecha y hora','datetime-local')}</>)}
    {page==='Recomendaciones'&&form('Nueva recomendación',BookOpen,'/recommendations',<>{f('consultationId','ID de consulta')}{f('text','Texto')}{f('authorize','Autorizar Telegram','checkbox')}</>)}
    {page==='Telegram'&&<Card title="Conexión del bot" icon={Send} subtitle="El token se configura únicamente en el servidor."><p>{!telegram?'Consultando estado…':telegram.connected?'Bot conectado: @'+telegram.username:telegram.configured?'No se pudo validar el token.':'Token pendiente de configuración.'} · Modo {telegram?.mode||'—'}</p><button className="secondary" onClick={()=>void checkTelegram()}>Comprobar conexión</button></Card>}
    {(page==='Contacto'||page==='Telegram')&&<div className="stack">{form('Verificar contacto',MessageCircle,'/contacts',<>{patientSelect()}{f('telegramId','ID de chat Telegram')}<Select name="purpose" label="Propósito" options={['RECORDATORIO','RECOMENDACION']}/>{f('verified','Contacto verificado','checkbox')}{f('consent','Consentimiento registrado','checkbox')}</>)}
      {page==='Telegram'&&form('Simular envío',Send,'/messages',<>{patientSelect()}{f('key','Clave única')}<Select name="purpose" label="Propósito" options={['RECORDATORIO','RECOMENDACION']}/>{f('appointmentId','ID de cita','text','',true)}{f('recommendationId','ID de recomendación','text','',true)}</>)}</div>}
    {page==='Usuarios'&&<div className="stack"><AdminUsers items={items} refresh={()=>void load()}/>
      {form('Crear cuenta aprobada',UserRoundPlus,'/users',<><EmailVerification/>{f('nationalId','Cédula ecuatoriana')}{f('name','Nombre')}{f('password','Contraseña','password')}<Select name="role" label="Rol" options={['OBSTETRA','ENFERMERIA','ADMIN_TECNICO']}/>{f('approvedBy','ID de obstetra aprobadora')}</>)}</div>}
    {page==='Auditoría'&&<Card title="Registro de actividad" icon={FileText}>{items.length?items.map(x=><div className="list-row" key={x.id}><span className="icon-box"><ScrollText size={18}/></span><div><strong>{x.action} · {x.entity}</strong><small>{prettyDate(x.createdAt)} · {x.result}</small><small className="mono">{x.entityId}</small></div></div>):<p>No hay actividad registrada.</p>}</Card>}
    <footer>Maternia <span>·</span> Prototipo académico <span>·</span> Datos ficticios</footer></main></div></div>
}
function PatientList({patients,open,nursing=false}:{patients:any[];open:(p:any)=>void;nursing?:boolean}){return <div className="patient-list">{patients.length?patients.map(p=><div className="list-row" key={p.id}><Portrait patient={p}/><div className="grow"><strong>{p.name}</strong><small>{p.identifier}</small></div>{!nursing&&<button className="secondary" onClick={()=>open(p)}>Abrir ficha <ArrowRight size={15}/></button>}</div>):<p className="empty">No se encontraron pacientes.</p>}</div>}
createRoot(document.getElementById('root')!).render(<App/>);
