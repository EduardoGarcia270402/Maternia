# Arquitectura de microservicios

Este documento reemplaza la decisión de monolito modular del Sprint 0 y aclara el Sprint 6. La decisión se tomó el 20/12/2026 y está pendiente de validación del docente.

## Por qué tres servicios

Se separa solo donde hay un límite real: datos que pertenecen a otro contexto, otro ritmo de ejecución, una dependencia externa o una necesidad de seguridad distinta. El requisito de tener CI por servicio no se usó como justificación.

| Servicio | Puerto | Base de datos | Responsabilidad | Por qué va aparte |
|---|---|---|---|---|
| Identidad | 3001 | `maternia_identidad` | Cuentas, solicitud y aprobación de altas, código por correo, JWT, roles, bloqueo por intentos, bitácora de acceso | Guarda credenciales. Ningún otro servicio necesita leer contraseñas ni usuarios. Es el contexto que se trabajó en el Laboratorio 04 |
| Clínico | 3002 | `maternia_clinico` | Pacientes, consentimiento de datos, antecedentes, episodios, consultas, correcciones, recomendaciones, reglas versionadas, seguimiento y citas | Es el núcleo del dominio. Consulta, regla, control y cita cambian en una sola transacción |
| Comunicaciones | 3003 | `maternia_comunicaciones` | Vinculación de Telegram, consentimiento por propósito, programación y envío de mensajes, reintentos | Depende de un sistema externo, tiene su propio proceso programado, guarda el token del bot y nunca lee historias clínicas |

El servicio clínico no se divide más (reglas, citas, seguimiento) porque esas piezas se modifican juntas. Partirlas obligaría a coordinar transacciones distribuidas sin ganar nada.

No se agregó un broker de mensajes ni un servicio de auditoría. Cada servicio audita lo suyo y la vista del administrador reúne las tres bitácoras.

## Comunicación entre servicios

- Gateway nginx: un solo origen (`/api/identidad`, `/api/clinico`, `/api/comunicaciones` y la web). Evita CORS y permite cookies `httpOnly` sin configuración extra.
- Autenticación (Laboratorio 04): Identidad firma un JWT RS256 de 15 minutos en cookie `httpOnly` y entrega un token de refresco opaco de 8 horas, rotado en cada uso. Si se presenta un refresco ya usado se cierran todas las sesiones de la persona. Clínico y Comunicaciones validan la firma con la clave pública (variable `JWT_PUBLIC_KEY` o JWKS de Identidad) sin llamarle en cada petición.
- Una suspensión revoca el refresco al instante; el acceso ya emitido caduca como máximo a los 15 minutos. Es una limitación asumida.
- Clínico → Comunicaciones usa el patrón outbox: la orden de recordatorio o de recomendación se guarda en la misma transacción que la cita o la recomendación, y un proceso la entrega con reintentos y clave idempotente (`cita:<id>`, `rec:<id>`). Entre servicios se usa un token HS256 de 60 segundos firmado con `INTERNAL_SECRET`.
- Cada servicio tiene su propia base, su esquema Prisma, sus migraciones y su usuario de PostgreSQL con permisos solo sobre su base.

## Estructura

```text
apps/web                   React + Vite (rutas por rol, sin lógica clínica)
services/identidad         NestJS + Prisma
services/clinico           NestJS + Prisma
services/comunicaciones    NestJS + Prisma + planificador + bot
packages/shared            validadores, fechas, reglas obstétricas, etiquetas, guards JWT
infra/                     Dockerfiles, nginx, creación de bases
```

## Decisiones técnicas que conviene conocer

- Deniega por defecto: toda ruta declara `@Roles`, `@Publico` o `@Interno`; si no declara nada, responde 403.
- El administrador técnico no accede a datos clínicos: las rutas clínicas solo admiten obstetra y enfermería (RN-08). Una prueba de integración lo verifica.
- Un solo episodio activo por paciente se garantiza en el servicio y con un índice único parcial en PostgreSQL.
- El número de historia (`HC-000001`) sale de una secuencia de la base de datos.
- En desarrollo los servicios se compilan con `tsc` y se reinician con `node --watch`. `tsx` no sirve porque no emite los metadatos de decoradores que Nest necesita para inyectar dependencias.

## Limitaciones conocidas

- El envío por Telegram real no se probó con un bot verdadero (no hay token en este entorno). Está implementado con la Bot API y verificado solo con pruebas que simulan la red. El sistema ya no tiene modo simulado: sin `TELEGRAM_BOT_TOKEN` no genera códigos QR ni envía mensajes, y la pantalla del bot lo muestra.
- Los mensajes de un bot de Telegram no van cifrados de extremo a extremo; por eso solo llevan fecha y propósito. El texto de una recomendación autorizada sí viaja tal como lo escribe la obstetra.
- No hay envío de prueba al chat del administrador (previsto en el plan). Queda pendiente.
- La corrección de dos avisos altos en la CLI de Prisma exige migrar a Prisma 7 (cambio mayor). No afecta a la imagen de ejecución.
