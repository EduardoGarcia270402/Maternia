import { expect, Page } from '@playwright/test';

export const CLAVE = process.env.SEED_PASSWORD ?? '';
export const MAILPIT = process.env.MAILPIT_URL || `http://127.0.0.1:${process.env.MAILPIT_WEB_PORT || 8125}`;

export async function entrar(page: Page, correo: string, clave = CLAVE) {
  await page.goto('/login');
  await page.getByLabel('Correo institucional').fill(correo);
  await page.getByLabel(/^Contraseña/).fill(clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
}
export async function salir(page: Page) {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
}
export async function irA(page: Page, enlace: string) { await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: enlace }).click(); }

/** Cédula ecuatoriana con dígito verificador válido, distinta en cada ejecución (datos ficticios). */
export function cedulaFicticia(): string {
  const base = '17' + String(Math.floor(Math.random() * 5)) + String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
  let suma = 0;
  for (let i = 0; i < 9; i++) { let n = Number(base[i]) * (i % 2 === 0 ? 2 : 1); if (n > 9) n -= 9; suma += n; }
  return base + ((10 - (suma % 10)) % 10);
}

/** Lee del buzón de pruebas (Mailpit) el último código de 6 dígitos enviado a un correo. */
export async function codigoDeCorreo(correo: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + correo)}`);
    const { messages } = (await r.json()) as { messages: { ID: string }[] };
    if (messages?.length) {
      const m = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json() as { Text: string };
      const codigo = /\b(\d{6})\b/.exec(m.Text)?.[1];
      if (codigo) return codigo;
    }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('No llegó el correo de activación');
}
