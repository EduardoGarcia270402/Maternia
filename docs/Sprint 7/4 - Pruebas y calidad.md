# Pruebas y calidad

Resultados de la ejecución del 20/12/2026 sobre la rama `rediseno-integral`.

## Qué se ejecuta y cómo

| Nivel | Herramienta | Comando | Cantidad |
|---|---|---|---|
| Unitarias del paquete compartido | Jest | `npm test -w @maternia/shared` | 81 |
| Unitarias de Identidad | Jest + repositorio simulado | `npm test -w @maternia/identidad` | 71 |
| Unitarias de Clínico | Jest + repositorio simulado | `npm test -w @maternia/clinico` | 105 |
| Unitarias de Comunicaciones | Jest + repositorio simulado | `npm test -w @maternia/comunicaciones` | 63 |
| Web (componentes, validaciones, API) | Vitest + Testing Library | `npm test -w @maternia/web` | 59 |
| Integración HTTP con PostgreSQL | Jest + Supertest | `npm run test:integration` | 7 + 10 + 8 |
| Extremo a extremo | Playwright | `npm run test:e2e` | 2 (flujo completo de los tres roles y tableta) |

Total: 379 pruebas unitarias, 25 de integración y 2 extremo a extremo.

Las unitarias siguen el patrón del Laboratorio 02: el repositorio se sustituye por un objeto simulado, los casos se numeran en una matriz (C01, C02…), cada uno con su escenario, el mock y la aserción, y se cubren casos exitosos y fallidos. Las de integración siguen el Laboratorio 04: se prueban los endpoints reales contra una base PostgreSQL de pruebas; el correo se sustituye por un captor y el extremo a extremo lee el código real del buzón de Mailpit.

## Cobertura (umbral 80 % de sentencias y líneas por servicio)

| Paquete | Sentencias | Ramas | Funciones | Líneas |
|---|---|---|---|---|
| shared | 89,8 % | 90,2 % | 86,0 % | 89,8 % |
| identidad | 98,2 % | 89,2 % | 89,7 % | 98,1 % |
| clinico | 96,3 % | 87,5 % | 90,3 % | 97,7 % |
| comunicaciones | 94,7 % | 88,0 % | 86,2 % | 97,6 % |
| web | 97,1 % | 96,7 % | 87,0 % | 97,1 % |

La cobertura mide servicios y utilidades, no controladores ni pantallas: esos se ejercitan en las pruebas de integración y de extremo a extremo.

## Qué verifican las pruebas importantes

- Permisos: el administrador recibe 403 en todas las rutas clínicas; enfermería no ve consultas, reglas ni citas; un usuario con cookie no puede usar las rutas internas entre servicios.
- RNF-03: un mensaje sin contacto verificado, sin consentimiento o con el consentimiento revocado se bloquea, y se vuelve a comprobar al enviar.
- RN-04: repetir el cálculo o la orden de envío no duplica controles ni mensajes.
- RN-09: un segundo episodio activo falla en el servicio y también si se intenta saltar el servicio y escribir en la base.
- RNF-05: 22 escenarios de fechas (normales, límite y excepción) incluyen fin de mes, fin de año, año bisiesto y entradas inválidas.
- La bitácora no contiene nombres, documentos ni texto clínico, y el mensaje de recordatorio no lleva datos clínicos.

## Hallazgos que las pruebas encontraron

- La búsqueda no encontraba «García» al escribir «garcia». Se agregó una columna de búsqueda normalizada.
- Una orden defectuosa bloqueaba toda la cola de envíos. Ahora solo se retiene el orden de la misma clave.
- Una caída de la base de datos tumbaba el proceso por una promesa sin captura en los procesos de fondo. Se corrigió y se probó.
- Los avisos de confirmación desaparecían al cambiar de pantalla; lo detectó el extremo a extremo.

## Regresión controlada (Laboratorio 02)

El ejercicio del laboratorio se ejecutó sobre `PacientesService.ficha`: se reemplazó la excepción de «no encontrada» por `return null` y se corrió `npx jest src/pacientes`. Falló una sola prueba de 31 («404 si no existe»), las demás siguieron pasando. Al restaurar el código pasaron las 31. No quedó captura de pantalla; el resultado se obtuvo en la terminal el 20/12/2026.

## Evidencia pendiente

- Rendimiento (RNF-04): no se midió.
- Respaldo y restauración (RNF-07): no implementado.
- Prueba de usabilidad con enfermería real (RNF-06) y cuestionario SUS: no realizados.

## Bot de Telegram

El bot se prueba en tres niveles. Las pruebas unitarias cubren la conversación (`/start`, botones de consentimiento, `/ajustes`, `/stop`) y el adaptador. La prueba de integración `services/comunicaciones/test/comunicaciones.int.ts` levanta el servicio con el bot conectado contra un servidor que imita la Bot API (`getMe`, `getUpdates`, `sendMessage` con botones, `answerCallbackQuery`) y recorre: conexión, QR con enlace `t.me`, aceptación de solo recordatorios, envío real de un recordatorio, bloqueo de una recomendación sin consentimiento, `/ajustes`, `/stop` con cancelación de lo pendiente, chats desconocidos y token equivocado. Lo que no se puede probar sin credenciales es el reparto real de Telegram; eso queda para una prueba manual con un bot creado en @BotFather.
