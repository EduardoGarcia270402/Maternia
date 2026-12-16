# Acceso clínico y diseño adaptable

Se renovó el acceso con una ilustración clínica propia, identidad rosa y blanca, campos accesibles y control de visibilidad de contraseña. La composición se apila en móviles y conserva dos columnas en pantallas amplias.

Se ajustaron navegación, formularios, tarjetas y controles para anchos reducidos. La sesión restaurada abre la sección correspondiente al rol.

## Referencias
Se consultaron los repositorios [MediSecure](https://github.com/KierllosMedhat/MediSecure) y [MediCore](https://github.com/Medicore-project/medicore-frontend) para orientar la organización del acceso clínico. La ilustración y los estilos se implementaron para Maternia.

## Verificación
Ejecutar `npx playwright test --config apps/web/playwright.config.ts`. Las pruebas usan Chrome instalado y respuestas simuladas de la API. Cubren acceso, navegación administrativa y secciones clínicas a 360, 768, 1280 y 1920 píxeles, incluyendo desbordamiento horizontal.
