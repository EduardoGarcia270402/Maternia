import { ServiceUnavailableException } from '@nestjs/common';
import { firmarTokenInterno } from './jwt-verifier';

/** Llamada servicio a servicio con token interno y tiempo máximo. */
export async function llamarInterno<T = unknown>(servicio: string, url: string, metodo: 'GET' | 'POST', cuerpo?: unknown, ms = 5000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + firmarTokenInterno(servicio) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(ms)
    });
  } catch { throw new ServiceUnavailableException('El servicio de destino no responde'); }
  if (!res.ok) throw new ServiceUnavailableException('El servicio de destino rechazó la solicitud (' + res.status + ')');
  return (await res.json()) as T;
}
