import React from 'react';
import {Activity, ArrowRight, Eye, EyeOff, HeartPulse, LockKeyhole, ShieldCheck, Stethoscope} from 'lucide-react';
import './responsive.css';

function ClinicalArtwork(){
 return <div className="clinical-art" aria-hidden="true">
  <svg viewBox="0 0 440 270" fill="none" className="art-illustration">
   <defs>
    <linearGradient id="art-card" x1="110" y1="30" x2="340" y2="240" gradientUnits="userSpaceOnUse"><stop stopColor="#fff8fc"/><stop offset="1" stopColor="#efc5d9"/></linearGradient>
    <linearGradient id="art-heart" x1="174" y1="70" x2="260" y2="165" gradientUnits="userSpaceOnUse"><stop stopColor="#d66b99"/><stop offset="1" stopColor="#a92e65"/></linearGradient>
   </defs>
   <circle cx="221" cy="137" r="121" stroke="#fff" strokeOpacity=".18"/>
   <circle cx="221" cy="137" r="100" stroke="#fff" strokeOpacity=".22"/>
   <g transform="rotate(-7 220 135)">
    <rect x="119" y="39" width="212" height="190" rx="25" fill="#571333" fillOpacity=".18" transform="translate(5 8)"/>
    <rect x="119" y="39" width="212" height="190" rx="25" fill="url(#art-card)" stroke="white" strokeOpacity=".8"/>
    <path d="M142 62h35" stroke="#c781a3" strokeWidth="5" strokeLinecap="round"/>
    <circle cx="305" cy="62" r="4" fill="#bd6993"/>
    <path d="M221 151l-37-35c-22-23 11-49 37-22 26-27 59-1 37 22z" fill="url(#art-heart)"/>
    <path d="M176 118h25l9-16 12 31 10-20 7 5h24" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M146 184h79m-79 15h130" stroke="#c781a3" strokeWidth="5" strokeLinecap="round"/>
   </g>
   <g fill="#fbe6f0" stroke="white" strokeOpacity=".8">
    <rect x="49" y="100" width="57" height="57" rx="18" transform="rotate(8 49 100)"/>
    <rect x="327" y="163" width="54" height="54" rx="17" transform="rotate(-8 327 163)"/>
   </g>
   <path d="M69 126h21m-10-10v20" stroke="#a72e65" strokeWidth="4" strokeLinecap="round"/>
   <path d="m342 187 7 6 13-16" stroke="#a72e65" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
   <path d="M77 62v12m-6-6h12m291 49v10m-5-5h10" stroke="#f9d7e8" strokeWidth="2" strokeLinecap="round"/>
  </svg>
 </div>
}

export function LoginScreen({onSubmit,notice,busy}:{onSubmit:(e:React.FormEvent<HTMLFormElement>)=>void;notice:React.ReactNode;busy:boolean}){
 const [visible,V]=React.useState(false);
 return <main className="auth-layout">
  <section className="auth-story">
   <div className="auth-brand"><span className="brand-mark"><Activity size={25}/></span><span><strong>Maternia</strong><small>CLÍNICA OBSTÉTRICA</small></span></div>
   <div className="auth-story-content">
    <span className="auth-kicker"><Stethoscope size={15}/> PORTAL CLÍNICO</span>
    <h2>Atención obstétrica<br/>en un solo lugar.</h2>
    <p>Historias clínicas, seguimiento y gestión del consultorio para el equipo asistencial.</p>
    <ClinicalArtwork/>
   </div>
   <div className="auth-story-footer"><HeartPulse size={17}/> Maternia · Espacio profesional</div>
  </section>
  <section className="auth-access">
   <div className="auth-form-wrap">
    <div className="auth-lock"><LockKeyhole size={24}/></div>
    <span className="eyebrow">Acceso profesional</span>
    <h1>Iniciar sesión</h1>
    <p>Ingresa con tu cuenta del consultorio para continuar.</p>
    {notice}
    <form className="auth-form" onSubmit={onSubmit}>
     <label className="field"><span>Correo electrónico</span><input name="email" type="email" autoComplete="username" placeholder="tu@consultorio.com" required/></label>
     <div className="field"><label htmlFor="login-password">Contraseña</label><span className="input-wrap"><input id="login-password" name="password" type={visible?'text':'password'} autoComplete="current-password" placeholder="Ingresa tu contraseña" required/><button type="button" className="reveal" aria-label={visible?'Ocultar contraseña':'Mostrar contraseña'} onClick={()=>V(!visible)}>{visible?<EyeOff size={19}/>:<Eye size={19}/>}</button></span></div>
     <button className="primary auth-submit" disabled={busy}>{busy?'Ingresando…':'Ingresar al portal'} <ArrowRight size={18}/></button>
    </form>
    <div className="auth-security"><ShieldCheck size={19}/><span>Acceso exclusivo para personal autorizado.</span></div>
   </div>
   <small className="auth-caption">Maternia · Prototipo académico</small>
  </section>
 </main>
}
