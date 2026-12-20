export const CONSENTIMIENTO_DATOS_VERSION = 'v1-2026-12';
export const CONSENTIMIENTO_DATOS_TEXTO =
  'Autorizo al consultorio a registrar y conservar mis datos personales y de salud para mi atención obstétrica. ' +
  'Entiendo que solo el personal autorizado del consultorio los consulta, que puedo pedir su corrección y que ' +
  'recibir mensajes por Telegram es opcional y se consulta aparte.';
export const PROPOSITOS = ['RECORDATORIO', 'RECOMENDACION'] as const;
export type Proposito = (typeof PROPOSITOS)[number];
