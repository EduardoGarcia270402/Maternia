# Integración continua y cobertura

El workflow valida backend, frontend y PostgreSQL en trabajos independientes para `desarrollo`, `pruebas`, `master` y `main`. Incluye TypeScript, pruebas unitarias, migraciones repetibles, datos iniciales, integración SMTP con Mailpit y flujo HTTP por rol.

La cobertura de líneas del backend exige un mínimo del 70 % y genera LCOV como artefacto. Playwright verifica navegación y adaptación en cuatro tamaños con Chromium. Los artefactos de compilación se publican tras una ejecución exitosa en main.

Para ejecutar localmente, usar `npm run test:coverage` y `npm run test:e2e`. Las pruebas de integración requieren PostgreSQL y Mailpit. El flujo HTTP requiere la API local y `RUN_HTTP_USAGE_TEST=1`.
