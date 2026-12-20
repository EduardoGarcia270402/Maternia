import {test,expect} from '@playwright/test';
import {PrismaClient} from '@prisma/client';
import {config} from 'dotenv';
import {resolve} from 'node:path';

test('recorrido real de atención y recordatorio simulado',async({page})=>{
 test.skip(process.env.RUN_CLINICAL_BROWSER_TEST!=='1','Requiere servicios locales y base de desarrollo');
 test.setTimeout(120000);
 config({path:resolve(process.cwd(),'.env')});
 const db=new PrismaClient();
 const stamp=Date.now().toString();
 const identifier='UI-'+stamp, code='UI-'+stamp;
 async function login(email:string){
  await page.getByLabel('Correo electrónico').fill(email+'@maternia.test');
  await page.getByLabel('Contraseña',{exact:true}).fill('MaterniaDemo2026!');
  await page.getByRole('button',{name:'Ingresar al portal'}).click();
 }
 async function nav(name:string){await page.getByRole('navigation').getByRole('button',{name,exact:true}).click()}
 try{
  await page.goto('http://localhost:5173');await login('enfermeria');
  await expect(page.getByRole('heading',{name:'Pacientes',exact:true,level:1})).toBeVisible();
  await page.getByLabel(/Código ficticio/).fill(identifier);
  await page.getByLabel(/Etiqueta de paciente/).fill('Paciente prueba '+stamp);
  await page.getByRole('button',{name:'Guardar registro'}).click();
  await expect(page.locator('.notice')).toContainText('Registro guardado');
  await page.getByRole('button',{name:'Cerrar sesión'}).click();await login('obstetra');
  await nav('Reglas');
  await page.getByLabel(/Código/).fill(code);
  await page.getByLabel(/Intervalo en días/).fill('28');
  await page.getByLabel(/Aviso en días/).fill('7');
  await page.getByLabel(/Antelación en días/).fill('7');
  await page.getByLabel(/Vigente desde/).fill('2026-01-01');
  await page.getByLabel(/Confirmo aprobación/).check();
  await page.getByRole('button',{name:'Guardar registro'}).click();
  await expect(page.locator('.notice')).toContainText('Registro guardado');
  await nav('Registrar consulta');
  await page.getByLabel(/Paciente/).first().selectOption({label:'Paciente prueba '+stamp+' · '+identifier});
  await page.getByLabel(/Fecha de referencia/).fill('2026-12-17');
  await page.getByRole('button',{name:'Guardar registro'}).first().click();
  await expect(page.locator('.notice')).toContainText('Registro guardado');
  await page.getByLabel(/Episodio/).selectOption({index:1});
  await page.getByLabel(/Fecha/).last().fill('2026-12-17');
  await page.getByLabel(/Motivo/).fill('Control ficticio');
  await page.getByRole('button',{name:'Guardar registro'}).last().click();
  await expect(page.locator('.notice')).toContainText('Registro guardado');
  await nav('Seguimiento');
  await page.getByLabel(/Paciente/).selectOption({label:'Paciente prueba '+stamp+' · '+identifier});
  await page.getByLabel(/Episodio/).selectOption({index:1});
  await page.getByLabel(/Regla aprobada/).selectOption({index:1});
  await page.getByRole('button',{name:'Guardar registro'}).click();
  const row=page.locator('.list-row').filter({hasText:'Paciente prueba '+stamp});
  await expect(row).toBeVisible();await row.getByRole('button',{name:'Confirmar'}).click();
  await expect(row).toContainText('CONFIRMADO');
  await nav('Citas');
  await page.getByLabel(/Paciente/).selectOption({label:'Paciente prueba '+stamp+' · '+identifier});
  await page.getByLabel(/Control confirmado/).selectOption({index:1});
  await page.getByLabel(/Fecha y hora/).fill('2027-01-14T10:00');
  await page.getByRole('button',{name:'Guardar registro'}).click();
  await expect(page.locator('.notice')).toContainText('Registro guardado');
  await nav('Telegram');
  await page.getByLabel(/Paciente/).selectOption({label:'Paciente prueba '+stamp+' · '+identifier});
  await page.getByLabel(/Verifiqué la identidad/).check();
  await page.getByLabel(/Registré el consentimiento/).check();
  await page.getByRole('button',{name:'Guardar registro'}).click();
  await expect(page.locator('.notice')).toContainText('Registro guardado');
  await page.getByLabel(/Cita/).selectOption({index:1});
  await page.getByLabel(/Revisé el destinatario/).check();
  await page.getByRole('button',{name:'Enviar mensaje'}).click();
  await expect(page.locator('.notice')).toContainText('simulado');
 }finally{
  const p=await db.patient.findUnique({where:{identifier}});
  if(p){
   await db.message.deleteMany({where:{patientId:p.id}});
   await db.consent.deleteMany({where:{patientId:p.id}});
   await db.telegramContact.deleteMany({where:{patientId:p.id}});
   await db.appointment.deleteMany({where:{patientId:p.id}});
   await db.followEvent.deleteMany({where:{episode:{patientId:p.id}}});
   await db.recommendation.deleteMany({where:{consultation:{patientId:p.id}}});
   await db.consultation.deleteMany({where:{patientId:p.id}});
   await db.episode.deleteMany({where:{patientId:p.id}});
   await db.patient.delete({where:{id:p.id}});
  }
  await db.ruleVersion.deleteMany({where:{code}});
  await db.$disconnect();
 }
});

