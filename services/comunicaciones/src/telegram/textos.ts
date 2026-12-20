import type { Proposito } from '@maternia/shared';

/** Versión del texto que ve la paciente al aceptar; queda guardada con cada consentimiento. */
export const TEXTO_VERSION = 'telegram-v1-2026-12';

export interface Boton { texto: string; dato: string }
export interface Respuesta { texto: string; botones?: Boton[] }

export const OPCIONES = { ambos: 'consentir:ambos', recordatorio: 'consentir:recordatorio', no: 'consentir:no' } as const;
export type Opcion = 'ambos' | 'recordatorio' | 'no';
export const PROPOSITOS_DE: Record<Opcion, Proposito[]> = { ambos: ['RECORDATORIO', 'RECOMENDACION'], recordatorio: ['RECORDATORIO'], no: [] };

export const pedirConsentimiento = (): Respuesta => ({
  texto: [
    'Hola, soy el asistente del consultorio MATERNIA.',
    'Con tu permiso te escribiré por aquí para:',
    '• Recordarte la fecha y la hora de tus citas.',
    '• Enviarte consejos generales que tu obstetra decida mandarte.',
    'Nunca envío diagnósticos ni datos médicos, porque los mensajes de un bot no son totalmente privados.',
    'Es voluntario y puedes retirarlo cuando quieras escribiendo /stop.',
    '¿Qué eliges?'
  ].join('\n'),
  botones: [
    { texto: 'Acepto recordatorios y consejos', dato: OPCIONES.ambos },
    { texto: 'Solo recordatorios de citas', dato: OPCIONES.recordatorio },
    { texto: 'No, gracias', dato: OPCIONES.no }
  ]
});

export const confirmacion = (o: Opcion): Respuesta => ({
  texto: o === 'no'
    ? 'Entendido, no te enviaré mensajes. Tu atención en el consultorio no cambia. Si cambias de idea, pídele al consultorio un código QR nuevo.'
    : `Listo, quedó registrado: ${o === 'ambos' ? 'recordatorios de citas y consejos de tu obstetra' : 'solo recordatorios de citas'}. Para cambiarlo escribe /ajustes; para dejar de recibir todo, /stop.`
});

export const AYUDA: Respuesta = { texto: 'Este chat solo envía recordatorios del consultorio MATERNIA.\n/ajustes cambia lo que aceptas recibir.\n/stop deja de enviarte mensajes.' };
export const SIN_VINCULO: Respuesta = { texto: 'Este chat aún no está vinculado a una paciente. Pide en el consultorio un código QR y escanéalo con la cámara de tu teléfono.' };
export const DETENIDO: Respuesta = { texto: 'Listo, ya no recibirás mensajes. Si quieres volver a recibirlos, escribe /ajustes.' };
