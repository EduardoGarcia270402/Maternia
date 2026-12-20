# Plan de rediseño integral de MATERNIA

Estado: aprobado el 20/12/2026 e implementado en la rama. Este documento conserva el plan original; lo que se hizo y lo que quedó pendiente está en [Sprint 7](Sprint%207.md). Desviaciones: no se implementó el envío de prueba al chat del administrador, el respaldo y restauración (RNF-07) ni la medición de rendimiento (RNF-04); el recorrido por pantallas se probó con agentes simulados y no con enfermería real.
Rama de trabajo: `rediseno-integral`, creada desde `origin/desarrollo` (commit `06b7f6d`). Al terminar se integra en `desarrollo` mediante pull request.

Fuentes: documento de requisitos `MATERNIA-NRC-36847-REQ-01` (Taller 2.1), Laboratorio 02 (pruebas unitarias con Jest y mocks), Laboratorio 04 (identidad, JWT, código de verificación y job de CI), código de `desarrollo` y observaciones de las pruebas manuales del equipo.

## 1. Diagnóstico del estado actual

1. El CI de `desarrollo` está en rojo: la cobertura del backend es de 80,9 % en líneas y 90,2 % en funciones, por debajo de los umbrales de 82 % y 93 % (run 50637625260).
2. Los dos servicios actuales comparten código, `schema.prisma` y migraciones. La base de identidad contiene tablas clínicas y la base clínica contiene tablas de usuarios. La separación existe en los puertos, pero no en el modelo.
3. La auditoría clínica se guarda en la base clínica y `/audit` solo lee la de identidad, así que nadie ve las acciones clínicas (RF-15 no se cumple).
4. La "aprobación de la obstetra" al crear cuentas es un desplegable que llena el administrador. La obstetra nunca aprueba nada (RN-08). Además, el administrador fija la contraseña del usuario y verifica un correo que no es suyo.
5. El administrador puede crear otros administradores y cambiar cualquier rol a administrador.
6. El código de la paciente, el código y la versión de las reglas se escriben a mano. No se registran nombres, apellidos, fecha de nacimiento ni documento.
7. Los antecedentes son un texto libre. No hay datos obstétricos estructurados.
8. Los episodios no se pueden cerrar. Se puede abrir planificación familiar con un embarazo activo.
9. Los recordatorios se envían en el momento: no hay planificador que use la antelación (RN-07, RF-14).
10. No existen las correcciones con valor anterior y motivo (RNF-02), aunque la tabla `Correction` existe. Tampoco hay revocación de consentimiento, reprogramación o anulación de citas, reactivación de cuentas ni bloqueo por intentos fallidos.
11. La vinculación de Telegram consiste en elegir un chat de una lista con el nombre que la persona puso en Telegram. Es fácil asociar el chat de otra persona (RSK-07).
12. La interfaz se organiza por módulos técnicos (Consulta, Citas, Recomendaciones, Telegram, Contacto). En cada pantalla hay que volver a elegir a la paciente, se muestran estados internos (`VIGENTE`, `ROJO`, `CREATE · Patient`) y la auditoría muestra UUID.
13. Enfermería no puede abrir la ficha, aunque el requisito le asigna ver y corregir la identificación y la historia inicial.

## 2. Decisiones ya tomadas por el equipo

- Dos consentimientos separados. El de tratamiento de datos es obligatorio para registrar a la paciente; sin él no se guarda nada. El de comunicación por Telegram es opcional y solo habilita los mensajes, de modo que la paciente puede atenderse aunque lo rechace.
- El administrador técnico gestiona todo lo relativo a cuentas: crear, editar, cambiar rol, suspender, reactivar y reenviar la activación. Consulta la bitácora de todos los servicios, que no guarda contenido clínico. No abre historias, consultas, reglas ni mensajes, porque RN-08 y la LOPDP tratan esos datos como categoría especial. Si el equipo quiere que vea datos clínicos, primero hay que cambiar RN-08 en el documento de requisitos.
- Nadie crea administradores desde la aplicación. El primero se crea con el seed en desarrollo o con un comando en despliegue.
- Todos los identificadores se generan solos. La interfaz nunca muestra UUID.
- Todo el trabajo va en una rama y se integra a `desarrollo` por pull request.

## 3. Microservicios: cuántos y por qué

El criterio es separar solo donde hay un límite real de dominio: datos que pertenecen a otro contexto, otro ciclo de ejecución, una dependencia externa o una necesidad de seguridad distinta. Que el curso pida CI por servicio no basta como motivo.

### 3.1 Propuesta: tres servicios

**Identidad y acceso** (lo que se trabajó en el Laboratorio 04)
- Responsabilidad: cuentas, aprobación de altas, activación por código, inicio de sesión, JWT, roles, bloqueo por intentos y auditoría de acceso.
- Por qué va aparte: guarda credenciales y su actor es el administrador. Ningún otro servicio necesita leer contraseñas ni la tabla de usuarios. Es el límite que el curso ya practicó.

**Clínico** (núcleo del dominio)
- Responsabilidad: pacientes, consentimiento de datos, antecedentes, episodios, consultas, correcciones, recomendaciones, reglas versionadas, seguimiento, citas y bandeja.
- Por qué no se divide más: consulta, episodio, regla, seguimiento y cita cambian juntos en una sola transacción. Al cerrar una consulta se calcula el próximo control y se agenda la cita. Partir esto en servicios de "reglas" o "citas" obligaría a coordinar transacciones distribuidas sin ganar nada.

**Comunicaciones** (Telegram)
- Responsabilidad: vinculación del contacto de Telegram, consentimiento de comunicación por propósito, programación de recordatorios, envío, reintentos, estado de entrega y configuración del bot.
- Por qué va aparte:
  1. Depende de un sistema externo. Si Telegram falla, la atención clínica sigue funcionando.
  2. Tiene otro ciclo de ejecución: un proceso programado que revisa cada minuto los envíos vencidos, con reintentos.
  3. Separa la seguridad: el token del bot solo existe en este servicio, que nunca lee historias clínicas. Recibe lo mínimo (paciente, fecha, propósito), como pide la sección 8 del documento de requisitos.
  4. Lo administra otro actor: la configuración del bot es del administrador técnico.

### 3.2 Lo que no se agrega

- Un broker de mensajes (RabbitMQ, Kafka). Para un consultorio basta HTTP interno con el patrón *outbox*: el servicio clínico guarda la orden de recordatorio en su propia transacción y un proceso la entrega a Comunicaciones con reintentos y clave idempotente. Así se cumple RN-04 sin otra pieza de infraestructura.
- Un servicio de auditoría. Cada servicio audita lo suyo y la vista del administrador reúne las tres bitácoras.

### 3.3 Infraestructura común

- **Gateway** (nginx en Docker Compose): un solo origen, con `/api/identidad`, `/api/clinico` y `/api/comunicaciones`. La web se sirve desde el mismo origen, lo que elimina los problemas de CORS y de cookies entre puertos.
- **Autenticación con JWT**, alineada con el Laboratorio 04:
  - Identidad firma tokens de acceso RS256 de 15 minutos en una cookie httpOnly y entrega un *refresh token* opaco de 8 horas, rotado y revocable en su base.
  - Clínico y Comunicaciones validan la firma con la clave pública (JWKS), sin llamar a Identidad en cada petición.
  - Una suspensión o un cambio de rol revoca el *refresh* de inmediato; el acceso vigente caduca en 15 minutos como máximo. Este límite queda documentado.
- **Llamadas entre servicios**: token de servicio firmado, con el *scope* propio de cada llamada interna.
- **Bases de datos**: una por servicio (`maternia_identidad`, `maternia_clinico`, `maternia_comunicaciones`), cada una con su propio esquema Prisma, sus migraciones y su usuario de PostgreSQL con permisos solo sobre su base.

### 3.4 Estructura del repositorio

```text
apps/web                   React + Vite
services/identidad         NestJS + Prisma (propio schema y migraciones)
services/clinico           NestJS + Prisma
services/comunicaciones    NestJS + Prisma + planificador
packages/shared            catálogos, etiquetas, validadores (cédula, correo), tipos de contrato
infra/gateway              nginx.conf
compose.yml                stack completo de desarrollo y pruebas
```

Cada servicio se organiza en módulos de NestJS por caso de uso: controlador delgado, servicio con las reglas, repositorio con Prisma y DTO validados con `class-validator` y `ValidationPipe`, como en los laboratorios. Los errores siguen un formato único con mensaje en español para la usuaria.

## 4. Modelo de datos por servicio

### 4.1 Identidad

- `Usuario`: correo (único y del dominio permitido), cédula (validada), nombres, apellidos, rol (`OBSTETRA`, `ENFERMERIA`, `ADMIN_TECNICO`), estado (`PENDIENTE_APROBACION`, `PENDIENTE_ACTIVACION`, `ACTIVA`, `SUSPENDIDA`, `RECHAZADA`), hash de la contraseña (vacío hasta la activación), intentos fallidos, bloqueada hasta, solicitada por, aprobada por y fecha.
- `CodigoVerificacion`: propósito (`ACTIVACION`, `RESTABLECER`), resumen HMAC-SHA-256, vencimiento a los 10 minutos, máximo 5 intentos y fecha de uso (Laboratorio 04). Se guarda en la base, no en memoria.
- `SesionRefresh`, `AuditoriaAcceso`.

### 4.2 Clínico

- `Paciente`: número de historia `HC-000001` generado por secuencia, tipo de documento (cédula o pasaporte), número (único; la cédula se valida con el dígito verificador), nombres, apellidos, fecha de nacimiento, teléfono opcional, consentimiento de datos (fecha, quién lo registró y versión del texto) y foto opcional.
- `AntecedentesIniciales`: motivo de ingreso (control de embarazo o planificación familiar), fórmula obstétrica (gestas, partos, cesáreas, abortos y su validación cruzada), FUM, grupo sanguíneo, antecedentes personales y familiares elegidos de catálogo, alergias (ninguna conocida o detalle) y observaciones libres opcionales.
- `Catalogo`: listas editables por la obstetra (antecedentes, métodos de planificación, motivos de consulta, motivos de cierre). Así se cumple "los campos los define la obstetra" sin cambiar código.
- `Episodio`: tipo, estado (`ACTIVO`, `CERRADO`), fecha de inicio, datos propios (embarazo: FUM y semanas calculadas; planificación: método y fecha de aplicación) y cierre (motivo, fecha y responsable).
- `Consulta` (inmutable), `Correccion` (campo, valor anterior, valor nuevo, motivo, autora y fecha), `Recomendacion` (estados `INTERNA` y `AUTORIZADA_TELEGRAM`).
- `Regla`: tipo, método, versión automática, intervalo, días de aviso, antelación del recordatorio, vigente desde, vigente hasta (se cierra sola cuando hay una versión nueva) y casos de referencia para RNF-05.
- `EventoSeguimiento`, `Cita` (`CONFIRMADA`, `ATENDIDA`, `NO_ASISTIO`, `REPROGRAMADA`, `ANULADA`), `Outbox`, `AuditoriaClinica`.

### 4.3 Comunicaciones

- `ContactoTelegram`: paciente (referencia opaca), chat, estado de verificación, quién lo verificó.
- `EnlaceVinculacion`: token de un solo uso con vencimiento.
- `ConsentimientoComunicacion`: propósito (recordatorios, recomendaciones), otorgado, revocado y origen (personal o la paciente con `/stop`).
- `Mensaje`: clave idempotente, propósito, fecha programada, estado, intentos y resultado técnico. Plantillas sin datos clínicos.
- `AuditoriaComunicaciones`.

Al ser un prototipo con datos ficticios, las bases se recrean desde migraciones nuevas. No se migran datos de la versión anterior.

## 5. Reglas de negocio nuevas o precisadas

- **RN-09 (episodio único activo).** Una paciente tiene como máximo un episodio activo.
  - Abrir un embarazo con planificación activa: el sistema ofrece cerrar la planificación con motivo "embarazo" en la misma operación.
  - Abrir planificación con un embarazo activo: se bloquea hasta cerrar el embarazo (parto, cesárea o aborto).
  - Si el ingreso declara embarazo y aún no hay episodios, el primer episodio solo puede ser de embarazo. Para cambiarlo hay que corregir el ingreso indicando el motivo.
- **RN-10 (fórmula obstétrica).** Partos + cesáreas + abortos ≤ gestas, y si hay embarazo actual, ≤ gestas − 1. La FUM no puede ser futura ni anterior a 45 semanas.
- **RN-11 (fechas).** La consulta no puede ser futura ni anterior al inicio del episodio. La cita debe ser futura. La fecha de nacimiento da una edad entre 10 y 60 años.
- **RN-12 (duplicados).** Si el documento ya existe, el registro se bloquea y se abre la ficha existente. Si coinciden nombres, apellidos y fecha de nacimiento, se muestra la posible coincidencia y hay que confirmar con un motivo (RF-01, RN-01).
- **RN-13 (regla vigente automática).** El cálculo usa la versión vigente según el tipo y el método del episodio. La obstetra no la elige. Si no existe, se muestra "requiere configuración de regla" y no se calcula ninguna fecha (RN-02).
- **RN-14 (acceso clínico).** Toda alta, reactivación o cambio de rol que dé acceso clínico queda pendiente hasta que la obstetra la apruebe. Los cambios de nombre o correo no lo necesitan (el correo nuevo se verifica).

## 6. Flujos rediseñados

### 6.1 Alta de una cuenta interna (PR-03, RF-12, RN-08, RN-14)

```mermaid
sequenceDiagram
 actor A as Administrador
 actor O as Obstetra
 actor U as Nuevo usuario
 A->>Identidad: Solicitar cuenta (correo @dominio, cédula, nombres, rol clínico)
 Identidad-->>O: Aparece en "Solicitudes de cuenta" (Inicio)
 O->>Identidad: Aprobar o rechazar con motivo
 Identidad->>U: Correo con código de 6 dígitos (Mailpit en desarrollo)
 U->>Identidad: Activar cuenta: correo + código + contraseña propia
 Identidad-->>U: Cuenta ACTIVA, inicio de sesión
```

El administrador nunca conoce la contraseña ni el código. Las cuentas bloqueadas por intentos se liberan solas a los 15 minutos o cuando el administrador lo hace.

### 6.2 Registro de una paciente nueva (PR-01, RF-01, RF-02)

Asistente de cuatro pasos para enfermería; el botón Siguiente se habilita solo cuando el paso es válido:
1. **Buscar primero.** Documento o nombre. Si hay coincidencia, se abre esa ficha (RN-12).
2. **Consentimiento de datos.** Se muestra el texto que la paciente lee o escucha y se marca la aceptación. Sin ella el asistente no avanza.
3. **Identificación.** Documento, nombres, apellidos, fecha de nacimiento (la edad se calcula sola) y teléfono opcional.
4. **Antecedentes.** Motivo de ingreso, fórmula obstétrica con contadores, FUM con semanas calculadas, grupo sanguíneo y casillas de antecedentes y alergias.
5. **Revisar y guardar.** Resumen de todo; al guardar se muestra el número de historia generado.

Al terminar, la ficha queda abierta con la acción siguiente sugerida: "Vincular Telegram (opcional)".

### 6.3 Consulta subsecuente (RF-03, RF-04, RF-05, RF-07, RF-08, RF-10, RF-11)

```mermaid
flowchart LR
 H[Inicio: citas de hoy] --> F[Abrir ficha]
 F --> R[Resumen: antecedentes, última consulta, episodio activo]
 R --> C[Registrar consulta: episodio activo preseleccionado]
 C --> Rec[Recomendaciones: interna o autorizada para Telegram]
 Rec --> P[Próximo control sugerido por la regla vigente]
 P --> Ag[Acordar fecha y hora con la paciente]
 Ag --> G[Guardar: consulta + evento confirmado + cita + recordatorio programado]
```

En una sola pantalla y una sola transacción. La cita de hoy pasa a `ATENDIDA` sola. Si no hay episodio activo, el formulario empieza por "Abrir episodio" con las opciones que RN-09 permite.

### 6.4 Vinculación de Telegram y consentimiento (RF-13, RN-05, RSK-07)

1. En la pestaña Comunicación de la ficha se genera un código QR con un enlace de un solo uso (`t.me/<bot>?start=<token>`, válido 15 minutos).
2. La paciente lo escanea con su teléfono y pulsa Iniciar. El bot asocia ese chat a la ficha correcta sin elegirlo de una lista.
3. El bot le explica qué le enviará (recordatorios de cita y, si ella quiere, recomendaciones autorizadas), aclara que es voluntario y que no lleva datos clínicos, y le muestra tres botones: aceptar ambos, solo recordatorios o no, gracias.
4. Lo que ella toca es el consentimiento: queda guardado con fecha, origen `PACIENTE_TELEGRAM` y versión del texto que leyó. Ese mismo gesto verifica que el teléfono es suyo, porque el QR solo se muestra en el consultorio y sirve una vez.
5. La ficha se actualiza sola. Quien atiende no puede otorgar consentimiento por la paciente; solo puede retirarlo si ella lo pide en persona.
6. La paciente puede escribir `/ajustes` para cambiar su elección o `/stop` para dejar de recibir todo; ambos quedan registrados.

Solo existe el bot real: sin `TELEGRAM_BOT_TOKEN` el sistema no genera códigos QR ni envía mensajes, y la pantalla del bot lo dice. `npm run test:integration` verifica el flujo completo contra un servidor que imita la Bot API de Telegram, sin salir a internet.

*Corrección del 20/12/2026:* la versión inicial pedía que la paciente dictara un código de 6 dígitos y que el personal marcara casillas de consentimiento. En la prueba manual se juzgó poco realista y poco defendible como consentimiento, y se reemplazó por la elección de la propia paciente en Telegram.

### 6.5 Recordatorio de cita (RF-14, RN-05, RN-07, RNF-03)

```mermaid
sequenceDiagram
 Clinico->>Clinico: Cita confirmada → Outbox (clave cita:id)
 Clinico->>Comunicaciones: Programar(paciente, fecha cita, antelación de la regla)
 Comunicaciones->>Comunicaciones: ¿Contacto verificado y consentimiento vigente?
 alt Sí
  Comunicaciones->>Comunicaciones: Mensaje PROGRAMADO para fecha − antelación
  Comunicaciones->>Telegram: Envío al vencer (3 reintentos con espera)
  Comunicaciones-->>Clinico: Estado ENVIADO o FALLIDO
 else No
  Comunicaciones-->>Clinico: BLOQUEADO con motivo (aviso en la bandeja)
 end
```

Reprogramar o anular la cita cancela el envío pendiente. Un fallo definitivo aparece en Inicio para que la obstetra use el contacto alternativo.

### 6.6 Reglas (RF-06, RN-02, RN-03, RNF-05)

La obstetra crea una regla nueva o una versión nueva de una existente. Antes de activarla, la pantalla ejecuta los casos de referencia y muestra cuáles coinciden. La versión anterior se cierra sola en la fecha de vigencia. Los cálculos ya hechos conservan la versión con la que se hicieron.

### 6.7 Administración (RF-12, RF-15)

- Cuentas: lista con estado legible y acciones según el estado (editar, cambiar rol, suspender, reactivar, reenviar activación, desbloquear). Las que dan acceso clínico van a aprobación.
- Bitácora: reúne Identidad, Clínico y Comunicaciones, con filtros por fecha, usuaria, acción y servicio. Muestra nombres y descripciones, no UUID.
- Bot: estado de conexión y envío de prueba al chat del propio administrador.

## 7. Interfaz: criterios y estructura

### 7.1 Marco de referencia

- **ISO 9241-210**, diseño centrado en las personas: se parte de las tareas reales de cada rol y se valida con usuarias representativas (sección 7.5).
- **ISO 9241-110:2020**, principios de interacción, aplicados así:
  - *Adecuación a la tarea*: la pantalla sigue el orden de la atención (cita → ficha → consulta → próxima cita), no el orden de las tablas.
  - *Autodescripción*: cada pantalla dice dónde está la usuaria, qué paciente tiene abierta y qué sigue.
  - *Conformidad con las expectativas*: vocabulario del consultorio (historia, FUM, control prenatal), fechas en formato local y nunca estados internos.
  - *Facilidad de aprendizaje*: el mismo patrón de ficha y formularios en todos los roles; asistentes para las tareas largas.
  - *Controlabilidad*: volver atrás sin perder datos, guardar borradores en el asistente y cancelar.
  - *Robustez ante errores de uso*: selectores en lugar de texto donde el dato es categórico, validación en línea, confirmación de acciones que no se deshacen y mensajes que dicen cómo corregir.
  - *Compromiso de la usuaria*: interfaz sobria, consistente y rápida.
- **ISO/IEC 25010**: atributos de usabilidad (reconocimiento de la adecuación, aprendizaje, operabilidad, protección contra errores, accesibilidad). En la edición 2023 se agrupan como "capacidad de interacción"; los nombres exactos se verifican antes de citarlos en el informe.
- **WCAG 2.2 nivel AA**: contraste de 4,5:1, el color nunca es la única señal (el semáforo lleva texto e icono), foco visible, navegación completa por teclado, etiquetas asociadas a cada campo, objetivos táctiles de al menos 24 px y anuncios de estado para lectores de pantalla.
- **Heurísticas de Nielsen**: se usan como lista de revisión en la evaluación heurística.

### 7.2 Navegación por rol

- **Obstetra**: Inicio (citas de hoy, bandeja de seguimiento, solicitudes de cuenta, envíos fallidos), Pacientes, Seguimiento, Reglas, Catálogos.
- **Enfermería**: Inicio (pacientes citadas hoy para preparar la atención), Pacientes y Registrar paciente.
- **Administrador**: Cuentas, Bitácora, Bot de Telegram.

### 7.3 Ficha de la paciente

Una cabecera fija con nombre, número de historia, edad, documento, episodio activo (semanas de gestación o método), próxima cita y estado de Telegram. Debajo, las pestañas:
- Resumen
- Antecedentes
- Consultas (línea de tiempo con correcciones visibles)
- Seguimiento y citas
- Comunicación
- Historial de cambios

Las acciones aparecen donde se usan. Enfermería ve Resumen, Antecedentes (solo identificación e ingreso, con corrección y motivo) y Comunicación.

### 7.4 Convenciones

- Nunca se muestran UUID, enums ni códigos técnicos. Toda etiqueta sale de `packages/shared`.
- Los campos obligatorios se marcan y se validan al salir del campo, con el error junto al campo.
- Las fechas van como `12 ene 2027` y las horas en formato de 24 horas, en `es-EC`.
- Cada lista vacía explica qué hacer ("No hay citas hoy. Busca una paciente para registrar una consulta").
- Las acciones que no se deshacen (suspender, anular cita, revocar consentimiento) piden confirmación con el efecto descrito.
- Diseño adaptable a tablet, que es el dispositivo probable en el consultorio, y a escritorio.
- Se mantiene la identidad visual rosa del Sprint 1, revisando el contraste.

### 7.5 Evaluación

- Prueba moderada de 5 tareas con 5 participantes que representen a cada rol. Se miden éxito, tiempo y errores. RNF-06 exige al menos 4 de 5 registros completados sin ayuda.
- Cuestionario SUS después de las tareas.
- Evaluación heurística por las dos personas del equipo.
- Medición del tiempo de la consulta subsecuente para KPI-05.

## 8. Pruebas

- **Unitarias con Jest** en los tres servicios, con mocks del repositorio y `@nestjs/testing`, como en el Laboratorio 02. Meta de 80 % en sentencias y ramas por servicio. Cada servicio lleva su matriz de casos (escenario, mock, aserción).
- **Integración HTTP con Supertest** contra una base PostgreSQL de pruebas por servicio, y Mailpit para Identidad (Laboratorio 04).
- **Contrato** entre Clínico y Comunicaciones: las órdenes de programación y cancelación se validan con el mismo esquema en ambos lados.
- **Matriz de permisos**: 3 roles × cada endpoint, positivos y negativos (RNF-01, KPI-04).
- **Reglas**: al menos 20 casos de referencia (normales, límite y excepción), ejecutados en cada cambio (RNF-05, KPI-03).
- **Idempotencia y bloqueo**: un cálculo repetido no duplica eventos (RN-04); el 100 % de los envíos sin contacto verificado, sin consentimiento o sin autorización se bloquea (RNF-03).
- **Frontend**: Vitest y Testing Library para componentes y validaciones.
- **End-to-end con Playwright** sobre el stack de Compose: alta de cuenta, registro de paciente, consulta con próxima cita y recordatorio simulado.
- **Regresión controlada**: el ejercicio del Laboratorio 02 se repite sobre un servicio del dominio y se deja como evidencia.

## 9. CI/CD

### 9.1 Ramas

`feature/*` → `desarrollo` (PR y CI) → `pruebas` (CI y e2e) → `master` (imágenes y versión).

`main` solo tiene los docs del Sprint 0, que ya están en `desarrollo`. Se propone dejar `master` como rama por defecto y archivar `main`. Requiere que el dueño del repositorio cambie la rama por defecto y active la protección de ramas con los checks obligatorios.

### 9.2 Jobs

Un único workflow con filtros por ruta: un cambio en `services/clinico` solo dispara los jobs del clínico, y `packages/shared` dispara todos.

1. `identidad`: lint, tipos, unitarias con cobertura, integración con PostgreSQL y Mailpit.
2. `clinico`: lint, tipos, unitarias con cobertura, casos de referencia de reglas, integración con PostgreSQL.
3. `comunicaciones`: lint, tipos, unitarias, contrato e integración con Telegram simulado.
4. `web`: lint, Vitest con cobertura y build.
5. `seguridad`: `npm audit --audit-level=high` y búsqueda de secretos.
6. `e2e` (PR hacia `pruebas` y `master`): `docker compose up` del stack completo, flujo HTTP de los tres roles y Playwright.
7. `imagenes` (push a `master`): build multi-etapa de cada servicio y del gateway con la web, y publicación en GitHub Container Registry con la etiqueta del commit y de la versión. Esta es la parte de entrega continua.
8. `release` (tag `v*`): GitHub Release con notas y enlaces a las imágenes.

Se reportan la cobertura de cada servicio y los resultados de Playwright como artefactos. Se fijan las versiones de imágenes (Mailpit, PostgreSQL) y se actualizan las acciones de GitHub a versiones que corren en Node 24.

### 9.3 Despliegue

Las imágenes quedan listas para desplegar. El despliegue a un entorno de demostración depende de elegir un proveedor y de configurar secretos, y queda como decisión pendiente (sección 11).

### 9.4 Dockerfiles

Multi-etapa: se compila TypeScript, se copian solo `dist` y las dependencias de producción, el proceso corre sin root y cada servicio tiene *healthcheck*. Las migraciones corren como un paso propio antes de arrancar el servicio.

## 10. Plan de ejecución por fases

Cada fase termina con el CI en verde y se puede revisar por separado.

- **Fase 0 · Base**: estructura del monorepo, `packages/shared`, los tres esqueletos NestJS con Jest, gateway, Compose y el CI por servicio.
- **Fase 1 · Identidad**: JWT RS256 y JWKS, solicitud, aprobación y activación por código, bloqueo por intentos, gestión de cuentas del administrador, auditoría de acceso, dominio permitido.
- **Fase 2 · Pacientes**: secuencia de historia, documento y duplicados, consentimiento de datos, antecedentes estructurados, catálogos, correcciones de identificación.
- **Fase 3 · Atención y seguimiento**: episodios con RN-09, consulta inmutable con correcciones, recomendaciones, reglas versionadas con casos de referencia, cálculo automático, citas con sus estados, bandeja y outbox.
- **Fase 4 · Comunicaciones**: enlace QR con código, consentimientos por propósito, `/stop`, planificador con reintentos, estados devueltos al clínico, bot del administrador.
- **Fase 5 · Interfaz**: ficha con pestañas, asistentes, Inicio por rol, bitácora unificada, accesibilidad y la revisión de la sección 7.
- **Fase 6 · Entrega**: imágenes, release, e2e completo, documentación del Sprint 7, matriz de trazabilidad RF/RNF → prueba, guía de ejecución y evidencias para el informe.

Riesgo principal: Eduardo sigue trabajando en `desarrollo`. Mientras dure la rama, conviene congelar cambios funcionales allí o repartir fases (por ejemplo, que él tome Comunicaciones desde la fase 4).

## 11. Decisiones que necesita el equipo

1. Tres servicios (Identidad, Clínico, Comunicaciones) con gateway y outbox. Recomendado.
2. JWT RS256 con JWKS y *refresh* revocable, alineado con el Laboratorio 04, en lugar de la sesión opaca consultada en cada petición. Recomendado.
3. Jest en los servicios, como en el Laboratorio 02, en lugar de `node:test`. Recomendado.
4. Vinculación de Telegram con QR y código de confirmación. Recomendado.
5. Dominio de correo permitido. Propuesta: `@maternia.test` en desarrollo, configurable por variable de entorno.
6. Lista inicial de catálogos (antecedentes, métodos, motivos). Propuesta: tomar como base la Historia Clínica Perinatal (CLAP/OPS) que usa el MSP, a confirmar con la obstetra.
7. Destino de despliegue: solo imágenes en GHCR, o además un entorno de demostración.
8. Reparto con Eduardo y congelamiento de `desarrollo`.
