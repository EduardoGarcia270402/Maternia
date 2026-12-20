# Microservicios

## Responsabilidades
**Identidad (3001)** gestiona autenticación, sesiones, cuentas, roles, auditoría de usuarios, verificación de correo y estado del bot.

**Clínico (3000)** gestiona pacientes, episodios, consultas, reglas, seguimiento, citas, recomendaciones, contactos y mensajes. Consulta a Identidad para validar cada sesión y aplica permisos localmente.

Cada proceso tiene su propio puerto y base PostgreSQL. Comparten servidor PostgreSQL en desarrollo y el esquema Prisma del repositorio. La base de identidad conserva las tablas del esquema inicial por compatibilidad; el servicio clínico no debe leerlas y el de identidad no debe leer las tablas clínicas. Para producción se requieren migraciones y credenciales SQL específicas por servicio.

## Ejecución
Ejecutar `docker compose --profile services up -d --build`. Los servicios auxiliares crean la base de identidad, aplican migraciones y cargan cuentas de demostración. El frontend se ejecuta con `npm run dev --workspace apps/web`.

Para desarrollo sin contenedores de aplicación, configurar `IDENTITY_DATABASE_URL`, crear y migrar esa base, y ejecutar `npm run dev`. Los endpoints públicos son `http://localhost:3000/api/v1` y `http://localhost:3001/api/v1`.

## Disponibilidad
Si Identidad no responde, el servicio clínico rechaza la operación con 503. Las sesiones revocadas se reflejan en la siguiente solicitud. El tiempo máximo de consulta de identidad es cuatro segundos.

## Verificación
Ejecutar `npm run lint`, `npm run test:coverage`, `npm run test:web` y `npm run test:integration`. El flujo HTTP completo usa `RUN_HTTP_USAGE_TEST=1` con ambos servicios disponibles.
