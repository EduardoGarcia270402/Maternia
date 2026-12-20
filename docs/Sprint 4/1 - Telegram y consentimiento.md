# Telegram y consentimiento

El flujo requiere contacto verificado, consentimiento vigente para el propósito y una cita confirmada o recomendación autorizada. El servidor comprueba estas condiciones antes de enviar y guarda el resultado técnico. La clave por origen y propósito evita reenvíos secuenciales.

Por defecto se simula el envío. Para un bot real se configura TELEGRAM_MODE=live y TELEGRAM_BOT_TOKEN en el entorno privado del servidor. Nunca se versiona el token. La vinculación y verificación de identidad siguen siendo manuales. No se ha realizado un envío real.

Pendientes para producción incluyen verificación mediante desafío, revocación operativa, cola con reintentos y deduplicación transaccional.
