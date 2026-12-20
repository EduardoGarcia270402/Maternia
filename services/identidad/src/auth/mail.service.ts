import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  async enviarCodigoActivacion(correo: string, nombre: string, codigo: string): Promise<void> {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'localhost', port: Number(process.env.SMTP_PORT || 1025), secure: false, connectionTimeout: 4000
    });
    try {
      await transport.sendMail({
        from: 'Maternia <no-responder@maternia.test>', to: correo,
        subject: 'Maternia · Tu código para activar la cuenta',
        text: `Hola ${nombre},\n\nTu código de activación es ${codigo}. Vence en 10 minutos.\nIngrésalo en la pantalla de activación junto con tu correo y elige tu contraseña.\n\nSi no esperabas este mensaje, ignóralo.`
      });
    } catch { throw new ServiceUnavailableException('No se pudo enviar el correo de activación. Intenta de nuevo en un momento.'); }
  }
}
