# Integración y entrega continuas

## Ramas

`feature/*` → `desarrollo` (PR y CI) → `pruebas` (CI completo y extremo a extremo) → `master` (imágenes y versión). El flujo `main` del repositorio solo contiene los documentos del Sprint 0, ya incluidos en `desarrollo`; se propone archivarlo y fijar `master` como rama por defecto. Ese cambio y la protección de ramas con los jobs como requisito de fusión los hace el dueño del repositorio en GitHub; no se pueden hacer desde el código.

## Jobs (`.github/workflows/ci.yml`)

| Job | Cuándo corre | Qué hace |
|---|---|---|
| cambios | siempre | Detecta qué servicios cambiaron con `dorny/paths-filter` |
| calidad | siempre | ESLint, tipos de todo el repositorio, pruebas del paquete compartido, búsqueda de secretos y auditoría de dependencias (bloquea en críticas; las altas de la CLI de Prisma se informan) |
| identidad, clinico, comunicaciones | si cambió el servicio o el paquete compartido | Compilación de tipos, unitarias con cobertura mínima de 80 %, migraciones aplicadas dos veces (repetibles), datos de demostración, integración HTTP contra su propio PostgreSQL y compilación |
| web | si cambió la web o el paquete compartido | Vitest con cobertura mínima de 80 % y compilación de producción |
| e2e | PR hacia `pruebas`/`master`, `pruebas`, `master`, etiquetas `v*` | Levanta la pila real con Docker Compose (imágenes, gateway, tres bases, buzón de correo) y ejecuta Playwright con todos los roles |
| imagenes | push a `master` o etiqueta `v*` | Construye y publica `identidad`, `clinico`, `comunicaciones` y `gateway` en GitHub Container Registry con etiquetas `sha-<commit>`, `<versión>` y `latest` (solo `master`) |
| publicacion | etiqueta `v*` | Crea la publicación de GitHub con notas automáticas |

Cada servicio usa su propia base de datos de CI, con su propio usuario, igual que en producción. Los secretos de las pruebas (`OTP_PEPPER`, `INTERNAL_SECRET`, contraseña de demostración) se generan en cada ejecución y no se guardan.

## Imágenes

`infra/Dockerfile.servicio` es multi-etapa con objetivos `ejecucion` (solo dependencias de producción, usuario sin privilegios, `HEALTHCHECK`) y `migracion` (incluye la CLI de Prisma). `infra/Dockerfile.gateway` construye la web y la sirve con nginx, con cabeceras de seguridad y política CSP restrictiva. Las migraciones corren como un paso aparte antes de arrancar cada servicio.

## Verificado localmente el 20/12/2026

- Las cuatro imágenes se construyeron con `docker compose --profile app up -d --build --wait`; los tres servicios y el gateway quedaron saludables.
- El recorrido de Playwright pasó completo contra el gateway en contenedores, también con la política CSP activa.
- Los jobs de GitHub Actions no se ejecutaron: no se subió nada al remoto. El archivo se validó solo localmente; la primera ejecución real puede requerir ajustes.

## Pendientes

- Elegir un destino de despliegue (hoy solo se publican imágenes) y configurar sus secretos.
- Migrar a Prisma 7 para cerrar los avisos de la CLI.
- Proteger las ramas en GitHub y exigir los jobs.
- Mantener `mailpit` y `postgres` en versiones fijadas (hoy `v1.21` y `17-alpine`).
