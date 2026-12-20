# Flujos y reglas de negocio

Los flujos se rehicieron después de que las pruebas manuales del equipo mostraran pantallas organizadas por módulo técnico, identificadores escritos a mano y ninguna aprobación real de la obstetra.

## Alta de una cuenta interna (PR-03, RF-12, RN-08, RN-14)

1. El administrador solicita la cuenta con correo institucional, cédula, nombres y rol (obstetra o enfermería). No define contraseña. No puede crear administradores.
2. La solicitud aparece en «Solicitudes de cuenta» de la obstetra, que aprueba o rechaza con motivo.
3. Al aprobar, Identidad genera un código de 6 dígitos (HMAC-SHA-256, vence a los 10 minutos, 5 intentos) y lo envía al correo de la persona. El administrador nunca lo ve.
4. La persona ingresa correo, código y elige su contraseña (12 caracteres con letras y números). Su cuenta queda activa.

Los cambios de rol y las reactivaciones siguen el mismo camino de aprobación. Suspender es inmediato y cierra las sesiones. No se puede suspender a la única obstetra activa ni cambiar el rol propio. Cinco intentos fallidos bloquean la cuenta 15 minutos.

## Registro de una paciente (PR-01, RF-01, RF-02, RN-01, RN-10)

Asistente de cinco pasos para enfermería:

1. Buscar por documento. Si existe, se abre esa historia y no se crea otra.
2. Consentimiento de tratamiento de datos. Sin aceptarlo no se avanza ni se guarda nada.
3. Identificación. Se detectan pacientes con apellido, primer nombre y fecha de nacimiento iguales y se pide un motivo para continuar.
4. Antecedentes con selectores: motivo de ingreso, fórmula obstétrica (validación cruzada), FUM con semanas de gestación calculadas, grupo sanguíneo, antecedentes personales y familiares desde listas y alergias.
5. Revisión y guardado. El número de historia se genera solo.

Un ingreso por embarazo abre su episodio. La planificación la abre la obstetra al elegir el método.

## Consulta subsecuente (RF-03 a RF-05, RF-07, RF-10, RF-11)

Una sola pantalla: datos de la consulta, recomendaciones (internas o autorizadas para Telegram) y próximo control. El control lo calcula la regla vigente del episodio; la obstetra no la elige. Si no hay regla vigente, el sistema lo dice y no inventa una fecha (RN-02). La fecha sugerida no se prellena: la cita se registra solo cuando la obstetra la escribe.

Al guardar, en una transacción: se crea la consulta (inmutable), las citas del mismo día pasan a atendidas, el control anterior se cumple o se reemplaza, se calcula el nuevo, se crea la cita y se encola el recordatorio con la antelación de la regla.

## Episodios (RN-09)

- Un solo episodio activo por paciente.
- Abrir un embarazo sobre una planificación activa cierra la planificación con el motivo «Embarazo», previa confirmación.
- Cerrar un episodio exige un motivo de lista, anula el seguimiento pendiente y cancela los recordatorios de sus citas.

## Seguimiento y citas (RF-09, RF-10, RN-04)

La bandeja muestra «Con cita» o el semáforo de tiempo (al día, próximo, vencido). El color indica tiempo y no gravedad. Reprogramar y anular conservan el historial y cancelan el recordatorio anterior. Calcular dos veces la misma fecha no duplica el control.

## Telegram y consentimiento (RF-13, RF-14, RN-05, RN-06, RN-07)

1. En la ficha se genera un código QR con un enlace de un solo uso, válido 15 minutos.
2. La paciente lo escanea con su teléfono y toca Iniciar; el bot asocia ese chat a la ficha.
3. El bot le explica qué recibirá y ella elige con un botón: recordatorios y recomendaciones, solo recordatorios, o no, gracias.
4. Esa elección es su consentimiento (con fecha y versión del texto) y verifica el contacto. El personal no consiente por ella.
5. La paciente puede escribir `/ajustes` para cambiarlo o `/stop` para revocarlo. El personal solo puede retirar un consentimiento si ella lo pide en persona.

Un mensaje solo sale con contacto verificado y consentimiento vigente, comprobados al programar y otra vez al enviar. Si falla, se reintenta tres veces con espera creciente y queda marcado para que la obstetra use el contacto alternativo. En modo de demostración nada sale a Telegram y el estado dice «simulado».

## Correcciones (RNF-02)

Corregir identificación, antecedentes o una consulta guarda el valor anterior, el nuevo, el motivo, la autora y la fecha. La consulta original sigue consultable en el historial de cambios.

## Reglas (RF-06, RN-03, RN-13, RNF-05)

Cada regla lleva versión automática, intervalo, días de aviso, antelación del recordatorio y vigencia. Una versión nueva cierra la anterior el día previo. Los casos de referencia se calculan antes de activar y, si alguno no coincide, la regla no se activa. Las reglas sembradas están marcadas como demostración y no son criterio clínico.

## Trazabilidad con el documento de requisitos

| Requisito | Dónde se cumple | Prueba |
|---|---|---|
| RF-01, RN-01 | Búsqueda por documento y similares | `pacientes.service.spec`, `clinico.int` |
| RF-02, RN-10 | Asistente y validación de fórmula y FUM | `obstetrico.spec`, `validaciones.test`, e2e |
| RF-03, RF-04 | Ficha y consultas inmutables | `atencion.service.spec`, `clinico.int` |
| RF-05, RN-09 | Episodios y índice único parcial | `episodios.service.spec`, `clinico.int` |
| RF-06, RF-07, RF-08, RN-02, RN-03 | Reglas versionadas y cálculo | `reglas.service.spec`, `dates.spec` (22 escenarios) |
| RF-09, RN-04 | Bandeja e idempotencia | `seguimiento.service.spec`, `atencion.service.spec` |
| RF-10 | Citas | `seguimiento.service.spec`, e2e |
| RF-11 | Recomendaciones autorizadas | `atencion.service.spec` |
| RF-12, RN-08, RN-14 | Cuentas, aprobación, permisos | `cuentas.service.spec`, `auth.int`, e2e |
| RF-13, RN-05 | Vinculación y consentimiento | `contactos.service.spec`, `comunicaciones.int` |
| RF-14, RN-06, RN-07, RNF-03 | Planificador y bloqueo | `mensajes.service.spec`, `comunicaciones.int` |
| RF-15 | Bitácora por servicio y vista unificada | integración de los tres servicios, e2e |
| RNF-01 | Guards y matriz por rol | `nest.spec`, integraciones |
| RNF-02 | Correcciones | `atencion.service.spec`, `clinico.int` |
| RNF-04 | No medido todavía | pendiente |
| RNF-06 | Aproximado con agentes simulados, no con enfermería real | ver documento de usabilidad |
| RNF-07 | No implementado en este sprint | pendiente |
