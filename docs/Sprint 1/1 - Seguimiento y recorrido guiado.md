# Seguimiento y recorrido guiado

## Alcance

La propuesta reformulada, sección 9 y RF-06 a RF-14, exige aprobación profesional, separación entre embarazo y planificación y consentimiento por propósito. El documento no proporciona intervalos clínicos aprobados.

## Reglas iniciales

La inicialización de desarrollo crea tres ejemplos pendientes de aprobación. DEMO-EMB usa 28 días, DEMO-PF-MENSUAL 30 y DEMO-PF-TRIMESTRAL 90. Son intervalos sintéticos para probar aritmética de días calendario. No representan pautas clínicas ni sustituyen la validación profesional. Cada versión muestra proceso, método, intervalo, aviso, antelación y vigencia. La obstetra debe revisar y aprobar la versión antes de usarla.

El cálculo suma días a la fecha de referencia. El aviso del semáforo usa el umbral de la regla y describe fechas, nunca gravedad. La antelación de recordatorio se almacena separadamente. El envío actual se inicia manualmente desde Telegram.

## Prueba manual

1. Inicia sesión como enfermería y registra una paciente ficticia con sus antecedentes iniciales.
2. Vincula su contacto y registra el consentimiento para recordatorios.
3. Inicia sesión como obstetra. En Reglas revisa una versión compatible y apruébala únicamente para el ejercicio académico.
4. En Registrar consulta selecciona a la paciente y crea un episodio con fecha de referencia. Registra una consulta subsecuente.
5. En Seguimiento selecciona paciente, episodio, fecha y regla aprobada. Calcula y confirma el control en el semáforo.
6. En Citas elige el control confirmado y registra la cita acordada.
7. En Telegram selecciona paciente, tipo de mensaje y cita. Revisa el destinatario y confirma el envío.
8. Para una recomendación, regístrala sobre una consulta, autorízala y registra el consentimiento específico antes del envío.

## Telegram

Docker usa modo simulated por defecto. El resultado SIMULADO confirma el recorrido local y no entrega mensajes. Para una prueba real configura TELEGRAM_MODE=live y TELEGRAM_BOT_TOKEN en el entorno local, reinicia los servicios y comprueba el bot. La paciente debe abrir el bot y enviar /start. Actualiza los chats, verifica la identidad y selecciona el chat privado. getUpdates requiere que el bot no tenga un webhook activo. Evita usar información clínica real durante las pruebas.
