# Sprint 7 — Rediseño integral

Rama: `rediseno-integral` (sale de `desarrollo`). Plan original: [0 - Plan de rediseño integral](0%20-%20Plan%20de%20redise%C3%B1o%20integral.md).

## Motivo

Las pruebas manuales del equipo sobre `desarrollo` mostraron que la interfaz no era intuitiva y que los flujos no estaban bien pensados: identificadores escritos a mano, ninguna aprobación real de la obstetra, antecedentes en texto libre, validaciones clínicas ausentes y navegación por módulos técnicos. Además el CI de backend estaba en rojo.

## Qué se entregó

- Tres microservicios con su propia base: Identidad, Clínico y Comunicaciones, más gateway y paquete compartido. [Arquitectura](1%20-%20Arquitectura%20de%20microservicios.md).
- Flujos rehechos: alta de cuentas con aprobación de la obstetra y código al correo de la persona, registro de pacientes en cinco pasos con consentimiento obligatorio, consulta en una pantalla, episodios con regla de uno activo, Telegram opcional con consentimiento explícito. [Flujos](2%20-%20Flujos%20y%20reglas%20de%20negocio.md).
- Interfaz organizada por tareas y por rol, centrada en la ficha de la paciente. [Usabilidad](3%20-%20Interfaz%20y%20usabilidad.md).
- 379 pruebas unitarias, 25 de integración HTTP y 2 extremo a extremo. [Pruebas](4%20-%20Pruebas%20y%20calidad.md).
- CI/CD con un job por servicio, extremo a extremo con Compose e imágenes versionadas. [CI/CD](5%20-%20CI-CD.md).

## Cómo ejecutarlo

Ver el README de la raíz.

## Qué no se hizo o no se verificó

- Telegram real: no se probó con un bot verdadero.
- Medición de rendimiento (RNF-04), respaldo y restauración (RNF-07) y prueba de usabilidad con enfermería real (RNF-06).
- Los jobs de GitHub Actions no se ejecutaron.
- Las reglas, las listas de antecedentes y los textos de consentimiento son una propuesta de trabajo: la obstetra debe validarlos antes de cualquier uso real.
- No se revisó con el docente si tres servicios es la decisión que espera la materia.
