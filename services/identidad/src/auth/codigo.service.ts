import { Injectable } from '@nestjs/common';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

/** Código de seis dígitos protegido con HMAC-SHA-256 y comparado en tiempo constante (Laboratorio 04). */
@Injectable()
export class CodigoService {
  private pepper(): string {
    const p = process.env.OTP_PEPPER;
    if (!p) throw new Error('OTP_PEPPER no configurado');
    return p;
  }
  generar(): string { return String(randomInt(0, 1_000_000)).padStart(6, '0'); }
  resumir(codigo: string): string { return createHmac('sha256', this.pepper()).update(codigo).digest('hex'); }
  validar(codigo: unknown, resumen: string): boolean {
    if (typeof codigo !== 'string' || !/^\d{6}$/.test(codigo) || !/^[a-f0-9]{64}$/.test(resumen)) return false;
    return timingSafeEqual(Buffer.from(this.resumir(codigo), 'hex'), Buffer.from(resumen, 'hex'));
  }
}
