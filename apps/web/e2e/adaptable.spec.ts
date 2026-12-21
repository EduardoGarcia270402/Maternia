import { expect, test } from '@playwright/test';
import { CLAVE, entrar } from './ayudas';

test.skip(!CLAVE, 'Falta SEED_PASSWORD');
test('en tableta el menú se abre con un botón y la ficha no se desborda', async ({ page }) => {
  await entrar(page, 'obstetra@maternia.test');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Pacientes' }).click();
  await page.getByRole('link', { name: 'Abrir ficha' }).first().click();
  const ancho = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, ventana: window.innerWidth }));
  expect(ancho.doc).toBeLessThanOrEqual(ancho.ventana + 1);
});
