# Datos de prueba y canales

## Datos locales

Con Docker y los servicios iniciados, ejecutar `node scripts/seed-clinical-test.mjs --approve-demo`. Crea tres pacientes ficticias, episodios, consultas, reglas sintéticas, controles confirmados, citas y recomendaciones. Los controles cubren vencido, próximo y al día. Las reglas son ejemplos académicos. El script no envía mensajes ni modifica pacientes existentes. La aprobación automática se limita a estas reglas de prueba.

## Dos teléfonos

Ambos participantes abren el bot y envían /start. Ejecutar `node scripts/test-telegram-two-phones.mjs` para listar los chats disponibles. Verificar los nombres con cada participante. En PowerShell, establecer `$env:TEST_CHAT_OPTIONS='1,2'` y ejecutar `node scripts/test-telegram-two-phones.mjs --send`. Se envían dos pruebas neutras y se muestran las confirmaciones. Los números son posiciones de la lista actual, por lo que deben revisarse antes de cada envío.

Los contactos clínicos mantienen su asociación única. Para pruebas de varios pacientes con los mismos dos teléfonos, usar esta prueba de transporte independiente y conservar el consentimiento clínico separado. Telegram conserva las actualizaciones pendientes por un tiempo limitado. Si la lista está vacía, enviar /start de nuevo. Un entorno real requiere persistir la vinculación verificada y usar un receptor de actualizaciones.

## Viabilidad

Telegram MTProto permite cuentas de usuario y operaciones de contactos como importContacts y resolvePhone. La búsqueda depende de privacidad, tiene límites y requiere proteger sesiones de usuario. La Bot API usa chat_id y necesita que el usuario inicie el chat. Para este consultorio se recomienda mantener el bot con vinculación consentida.

Para WhatsApp usar la plataforma oficial Cloud API de Meta. El destinatario se identifica por teléfono internacional y el emisor por phone_number_id. Se requieren credenciales de negocio, consentimiento y plantillas aprobadas para los mensajes que correspondan fuera de la ventana de atención. El proveedor queda pendiente de implementación y configuración de Meta.

Fuentes oficiales

- https://core.telegram.org/api/contacts
- https://core.telegram.org/bots/api
- https://developers.facebook.com/documentation/business-messaging/whatsapp/overview
