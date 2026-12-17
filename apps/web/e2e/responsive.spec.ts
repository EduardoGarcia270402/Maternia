import {test,expect} from '@playwright/test';
for(const viewport of [{width:360,height:800},{width:768,height:1024},{width:1280,height:800},{width:1920,height:1080}]){
 test.describe(viewport.width+'px',()=>{
  test.use({viewport});
  test('acceso adaptable y contraseña visible',async({page})=>{
   await page.route('**/api/v1/me',r=>r.fulfill({status:401,json:{message:'Unauthorized'}}));
   await page.goto('/');
   await expect(page.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible();
   await page.getByLabel('Contraseña',{exact:true}).fill('prueba');
   await page.getByRole('button',{name:'Mostrar contraseña'}).click();
   await expect(page.getByLabel('Contraseña',{exact:true})).toHaveAttribute('type','text');
   const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:window.innerWidth,elements:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>window.innerWidth+1).slice(0,8).map(e=>[e.tagName,e.className])}));
   expect(overflow.width, JSON.stringify(overflow)).toBeLessThanOrEqual(overflow.viewport);
  });
  test('navegación y pantallas administrativas adaptables',async({page})=>{
   await page.route('**/api/v1/**',r=>r.fulfill({json:r.request().url().endsWith('/me')?{id:'admin',name:'Administrador demo',role:'ADMIN_TECNICO'}:[]}));
   await page.goto('/');
   await expect(page.getByRole('heading',{name:'Usuarios y roles'})).toBeVisible();
   if(viewport.width<=1000)await page.getByRole('button',{name:'Abrir menú'}).click();
   await page.getByRole('button',{name:'Auditoría'}).click();
   await expect(page.getByRole('heading',{name:'Auditoría',exact:true})).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  });
 });
}
for(const width of [360,768,1280,1920]){
 test('pantallas clínicas sin desbordamiento · '+width,async({page})=>{
  await page.setViewportSize({width,height:850});
  await page.route('**/api/v1/**',r=>r.fulfill({json:r.request().url().endsWith('/me')?{id:'o',name:'Jennifer Soto',role:'OBSTETRA'}:[]}));
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Panel principal'})).toBeVisible();
  for(const title of ['Pacientes','Historia clínica','Registrar consulta','Seguimiento','Citas','Recomendaciones','Telegram','Reglas']){
   if(width<=1000)await page.getByRole('button',{name:'Abrir menú'}).click();
   await page.getByRole('navigation').getByRole('button',{name:title,exact:true}).click();
   await expect(page.getByRole('heading',{name:title,exact:true,level:1})).toBeVisible();
   const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:window.innerWidth,elements:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>window.innerWidth+1).slice(0,8).map(e=>[e.tagName,e.className])}));
   expect(overflow.width,title+' '+JSON.stringify(overflow)).toBeLessThanOrEqual(overflow.viewport);
  }
 });
}
