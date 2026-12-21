import { expect, test } from '@playwright/test';
import { CLAVE, cedulaFicticia, codigoDeCorreo, entrar, irA, salir } from './ayudas';

const sello = Date.now().toString().slice(-7);
const correo = `enfermera.${sello}@maternia.test`;
const claveNueva = 'Clave-E2E-' + sello + 'x';
const doc = cedulaFicticia();

test.skip(!CLAVE, 'Falta SEED_PASSWORD (ejecuta npm run preparar y npm run db:seed)');

test('de la cuenta nueva a la consulta con recordatorio: todos los roles y los tres servicios', async ({ page }) => {
  // 1. El administrador solicita la cuenta; no define contraseña y no puede crear administradores.
  await entrar(page, 'admin@maternia.test');
  await expect(page.getByRole('heading', { name: 'Cuentas del consultorio' })).toBeVisible();
  await page.goto('/pacientes'); await expect(page).toHaveURL(/\/cuentas$/); // sin acceso clínico
  await page.getByRole('button', { name: 'Solicitar cuenta' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo.getByLabel(/Rol/)).not.toContainText('Administrador');
  await dialogo.getByLabel(/Correo institucional/).fill('alguien@gmail.com');
  await dialogo.getByLabel(/Cédula/).fill(cedulaFicticia());
  await dialogo.getByLabel(/Nombres/).fill('Elena');
  await dialogo.getByLabel(/Apellidos/).fill('Prueba' + sello);
  await dialogo.getByLabel(/Rol/).selectOption('ENFERMERIA');
  await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(dialogo.getByText('Solo se admiten correos @maternia.test')).toBeVisible();
  // Al escribir nombre y apellido aparecen correos libres para elegir; el primero ocupado se descarta.
  const sugerencia = dialogo.getByRole('group', { name: 'Correos sugeridos' }).getByRole('button').first();
  await expect(sugerencia).toBeVisible();
  await expect(sugerencia).toContainText('@maternia.test');
  await dialogo.getByLabel(/Correo institucional/).fill(correo);
  await dialogo.getByLabel(/Cédula/).fill(doc);
  await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click();
  await expect(page.getByText('Espera la aprobación de la obstetra').first()).toBeVisible();
  await salir(page);

  // 2. La obstetra aprueba; solo entonces llega el código al correo de la persona.
  await entrar(page, 'obstetra@maternia.test');
  await irA(page, 'Solicitudes de cuenta');
  await page.getByRole('listitem').filter({ hasText: correo }).getByRole('button', { name: 'Aprobar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Aprobar' }).click(); // la aprobación pide confirmación
  await expect(page.getByText(/Se envió el código de activación/)).toBeVisible();
  await salir(page);

  // 3. La persona activa su cuenta con el código y elige su contraseña.
  const codigo = await codigoDeCorreo(correo);
  await page.goto('/activar');
  await page.getByLabel(/^Correo institucional/).fill(correo);
  await page.getByLabel(/Código de 6 dígitos/).fill(codigo);
  await page.getByLabel(/^Contraseña nueva/).fill('corta');
  await page.getByLabel(/^Repite la contraseña/).fill('corta');
  await page.getByRole('button', { name: 'Activar cuenta' }).click();
  await expect(page.getByText('La contraseña debe tener al menos 12 caracteres')).toBeVisible();
  await page.getByLabel(/^Contraseña nueva/).fill(claveNueva);
  await page.getByLabel(/^Repite la contraseña/).fill(claveNueva);
  await page.getByRole('button', { name: 'Activar cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();

  // 4. Enfermería registra la paciente: busca primero, acepta el consentimiento y usa selectores.
  await entrar(page, correo, claveNueva);
  await page.getByRole('link', { name: 'Registrar paciente' }).first().click();
  await page.getByLabel(/^Número de documento/).fill(doc);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await expect(page.getByText(/No hay una historia con ese documento/)).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled(); // sin consentimiento no avanza
  await page.getByLabel(/La paciente leyó o escuchó/).check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel(/^Nombres/).fill('Lucía');
  await page.getByLabel(/^Apellidos/).fill('Ficticia' + sello);
  await page.getByLabel(/^Fecha de nacimiento/).fill('1997-03-15');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel(/^Motivo de ingreso/).selectOption('EMBARAZO');
  await page.getByLabel(/^Gestas/).fill('2'); await page.getByLabel(/^Partos/).fill('3');
  const dias = (n: number) => new Date(Date.now() - 5 * 3600000 - n * 86400000).toISOString().slice(0, 10);
  await page.getByLabel(/Fecha de última menstruación/).fill(dias(63));
  await page.getByRole('button', { name: 'Revisar' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /no pueden superar las gestas anteriores/ })).toBeVisible(); // validación cruzada
  await page.getByLabel(/^Partos/).fill('1');
  await page.getByLabel(/^Hipertensión arterial/).first().check();
  await page.getByRole('button', { name: 'Ninguna conocida' }).click();
  await expect(page.getByText(/9 semanas y 0 días/)).toBeVisible();
  await page.getByRole('button', { name: 'Revisar' }).click();
  await page.getByRole('button', { name: 'Guardar historia' }).click();
  await expect(page.getByText(/Número de historia HC-\d{6}/)).toBeVisible();
  await page.getByRole('link', { name: 'Abrir ficha' }).click();
  await expect(page.getByRole('heading', { name: 'Lucía Ficticia' + sello })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Consultas' })).toHaveCount(0); // enfermería no ve el historial clínico

  // 5. Telegram (opcional): con el bot conectado aparece el QR; sin conectar, el sistema lo dice. La aceptación la hace la paciente en su teléfono.
  await page.getByRole('link', { name: 'Comunicación' }).click();
  await page.getByRole('button', { name: 'Generar código QR' }).click();
  await expect(page.getByAltText('Código QR para abrir el bot de Telegram').or(page.getByText('El bot de Telegram no está conectado'))).toBeVisible();
  await expect(page.getByRole('button', { name: 'Revocar' })).toHaveCount(0); // nadie consiente por la paciente
  await salir(page);

  // 6. La obstetra registra la consulta: una sola pantalla, control sugerido y cita con recordatorio.
  await entrar(page, 'obstetra@maternia.test');
  await irA(page, 'Pacientes');
  await page.getByLabel(/^Buscar paciente/).fill('ficticia' + sello); // sin tildes ni mayúsculas
  await expect(page.getByRole('link', { name: 'Abrir ficha' })).toHaveCount(1);
  await page.getByRole('link', { name: 'Abrir ficha' }).click();
  await expect(page.getByText(/Embarazo · 9 sem/)).toBeVisible();
  await page.getByRole('link', { name: 'Registrar consulta' }).first().click();
  await page.getByRole('button', { name: 'Guardar consulta' }).click();
  await expect(page.getByText('Elige el motivo')).toBeVisible();
  await page.getByLabel(/^Motivo/).selectOption('CONTROL_PRENATAL');
  await page.getByLabel(/^Observaciones de la consulta/).fill('Control sin novedades (dato ficticio).');
  await page.getByRole('button', { name: 'Agregar' }).click();
  await page.getByLabel(/^Recomendación 1/).fill('Mantener una buena hidratación.');
  await page.getByLabel(/Autorizo enviarla/).check();
  await expect(page.getByText(/Sugerido:/)).toBeVisible();
  await page.getByRole('button', { name: 'Proponer esta fecha a la paciente' }).click();
  await page.getByRole('button', { name: 'Guardar consulta' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /Confirma que la paciente aceptó/ })).toBeVisible();
  await page.getByLabel('La paciente aceptó esta fecha y hora').check();
  await page.getByRole('button', { name: 'Guardar consulta' }).click();
  await expect(page.getByText('Consulta guardada.')).toBeVisible();
  await expect(page.getByText('Control sin novedades (dato ficticio).')).toBeVisible();

  // 7. Seguimiento, recordatorio y recomendación llegaron al servicio de comunicaciones por la cola.
  await page.getByRole('link', { name: 'Seguimiento y citas' }).click();
  await expect(page.getByText('Cita acordada').first()).toBeVisible();
  await page.getByRole('link', { name: 'Comunicación' }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText('Recordatorios de cita').last()).toBeVisible();
    await expect(page.getByText(/Programado|Bloqueado|Enviado/).first()).toBeVisible();
  }).toPass({ timeout: 30_000 });
  await salir(page);

  // 8. La bitácora reúne los tres servicios y no contiene texto clínico.
  await entrar(page, 'admin@maternia.test');
  await irA(page, 'Bitácora');
  await expect(page.getByText('Registró una consulta en la historia').first()).toBeVisible();
  await expect(page.getByText(/Aprobó la solicitud/).first()).toBeVisible();
  await expect(page.getByText('Control sin novedades')).toHaveCount(0);
});
