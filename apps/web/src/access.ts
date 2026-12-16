export function landingPage(role:string){
 return role==='ADMIN_TECNICO'?'Usuarios':role==='ENFERMERIA'?'Pacientes':'Panel';
}
export function rolePages(role:string):string[]{
 if(role==='ADMIN_TECNICO')return ['Usuarios','Auditoría'];
 if(role==='ENFERMERIA')return ['Pacientes','Contacto'];
 if(role==='OBSTETRA')return ['Panel','Pacientes','Historia','Consulta','Seguimiento','Citas','Recomendaciones','Telegram','Reglas'];
 return [];
}
export function formatClinicalDate(value:string){
 if(!value)return '—';
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return '—';
 return date.toLocaleDateString('es-EC',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
}
