import { RefreshCw } from 'lucide-react';
import { api } from '../api';
import { useCarga } from '../hooks';
import { Alerta, Boton, Cargando, Encabezado, Etiqueta, Tarjeta } from '../ui/componentes';

export function Bot() {
  const bot = useCarga(() => api<any>('comunicaciones', '/bot/estado'), []);
  const b = bot.datos;
  return <>
    <Encabezado titulo="Bot de Telegram" descripcion="Estado de la conexión que usa el consultorio para enviar recordatorios y recomendaciones autorizadas." acciones={<Boton variante="secundario" onClick={() => void bot.recargar()}><RefreshCw size={16} aria-hidden="true" />Comprobar de nuevo</Boton>} />
    {bot.error && <Alerta tono="peligro">{bot.error}</Alerta>}
    <Tarjeta>{bot.cargando && !b ? <Cargando /> : b && <dl className="datos">
      <div><dt>Token configurado</dt><dd>{b.configurado ? 'Sí' : <Etiqueta tono="peligro">No</Etiqueta>}</dd></div>
      <div><dt>Conexión con Telegram</dt><dd>{b.conectado ? <Etiqueta tono="ok">Conectado como @{b.usuario}</Etiqueta> : <Etiqueta tono="peligro">Sin conexión</Etiqueta>}</dd></div></dl>}</Tarjeta>
    {b && !b.conectado && <Alerta tono="peligro" titulo={b.configurado ? 'Telegram rechazó el token o no hay internet' : 'Falta conectar el bot'}>Mientras no esté conectado no se pueden generar códigos QR ni enviar mensajes. Pasos: 1) en Telegram abre @BotFather y escribe /newbot; 2) copia el token que te entrega; 3) quien administra el servidor ejecuta «npm run telegram», pega el token y reinicia el sistema; 4) vuelve aquí y pulsa «Comprobar de nuevo». El token nunca se guarda en la base de datos ni se muestra en esta pantalla.</Alerta>}
    {b?.conectado && <Alerta tono="ok" titulo="Bot activo">Enlace público del bot: https://t.me/{b.usuario}. Los códigos QR apuntan a ese enlace.</Alerta>}
    <Tarjeta titulo="Cómo funciona con la paciente">
      <ol className="pasos">
        <li>La enfermera o la obstetra genera un <strong>código QR</strong> en la ficha de la paciente (pestaña Comunicación).</li>
        <li>La paciente lo escanea con la cámara de su teléfono. Se abre el bot en Telegram y ella toca «Iniciar».</li>
        <li>El bot le explica qué le enviará (recordatorios de cita y, si ella quiere, recomendaciones) y le muestra tres botones: aceptar todo, solo recordatorios o no, gracias.</li>
        <li>Su elección queda registrada como consentimiento, con fecha y versión del texto. La ficha se actualiza sola.</li>
        <li>En cualquier momento puede escribir <strong>/ajustes</strong> para cambiar su elección o <strong>/stop</strong> para no recibir nada.</li></ol>
    </Tarjeta>
    <Alerta tono="aviso" titulo="Privacidad">Los mensajes de un bot de Telegram no van cifrados de extremo a extremo, por eso solo llevan fecha y propósito, sin datos clínicos. El servicio de Comunicaciones nunca lee historias clínicas.</Alerta>
  </>;
}
