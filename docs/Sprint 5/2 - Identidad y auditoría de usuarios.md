# Identidad y auditoría

## Interfaz
El selector de foto utiliza un botón con bordes y vista previa. Acepta PNG y JPEG de hasta 5 MB.

## Cuentas
El administrador técnico crea cuentas con correo verificado, cédula ecuatoriana de persona natural y aprobación de una obstetra activa. La cédula se valida por provincia y dígito verificador módulo 10. El sistema no consulta el Registro Civil ni confirma identidad legal.

Solo el administrador técnico puede cambiar roles. El cambio revoca las sesiones de la cuenta y registra el rol anterior, el nuevo y el actor. El historial por usuario incluye creación, cambios de rol y suspensión.

## Correo en desarrollo
Ejecutar `docker compose up -d mailpit` y abrir http://localhost:8025. En Usuarios y roles, enviar el código, consultarlo en Mailpit y verificarlo antes de guardar. Los códigos duran diez minutos y admiten cinco intentos. El token es de un solo uso.

Mailpit captura mensajes localmente y no demuestra acceso a un buzón externo. Para producción se requiere un proveedor SMTP real, almacenamiento compartido de desafíos y controles de abuso adicionales. Los desafíos actuales se pierden al reiniciar la API.

## Pruebas
`npm test` cubre validaciones y permisos. `RUN_MAILPIT_TEST=1` habilita la prueba SMTP en la suite de integración. En PowerShell usar `$env:RUN_MAILPIT_TEST='1'` antes de ejecutar `npm run test:integration --workspace apps/api`.
