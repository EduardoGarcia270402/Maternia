# ESLint y cobertura ampliada

ESLint valida TypeScript, variables sin uso y reglas de hooks de React. CI falla ante errores de análisis estático.

La cobertura del backend exige 82 % de líneas, 75 % de ramas y 93 % de funciones. Las pruebas de servicios, sesiones y administración amplían los escenarios de autorización.

Vitest cubre la navegación por rol y el acceso clínico. Su umbral exige 95 % de líneas, funciones y sentencias, y 90 % de ramas de los módulos incluidos. El resto de la interfaz mantiene pruebas de navegación responsive con Playwright.

Ejecutar `npm run lint`, `npm run test:coverage` y `npm run test:web`. Los informes LCOV y HTML se generan en `coverage/`.

La auditoría de npm detectó cinco avisos de severidad alta en dependencias. La corrección propuesta implica actualizaciones mayores de Prisma y Zod y requiere una migración independiente.
