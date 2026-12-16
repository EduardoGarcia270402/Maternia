# Conexión del bot

1. Abrir [BotFather](https://t.me/BotFather) en Telegram y ejecutar /newbot.
2. Guardar el token en el archivo local .env como TELEGRAM_BOT_TOKEN. Mantener TELEGRAM_MODE=simulated durante la configuración.
3. Reiniciar la API y abrir Telegram en MATERNIA para comprobar la conexión con getMe.
4. Para habilitar entrega real, establecer TELEGRAM_MODE=live y reiniciar la API. Verificar el chat privado del destinatario y registrar consentimiento por propósito antes de enviar.

El destinatario debe iniciar la conversación con el bot. El identificador de chat se verifica manualmente con el procedimiento autorizado. Nunca compartir el token en el chat ni subirlo a Git.
