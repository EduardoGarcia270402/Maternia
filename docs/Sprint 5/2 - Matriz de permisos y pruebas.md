# Permisos y verificación

| Función | Obstetra | Enfermería | Administrador técnico |
|---|---|---|---|
| Sesión | Sí | Sí | Sí |
| Buscar y registrar ficha inicial | Sí | Sí | No |
| Consultar episodios y consultas previas | Sí | No | No |
| Crear episodios y consultas | Sí | No | No |
| Reglas, cálculo y confirmación | Sí | No | No |
| Citas y recomendaciones | Sí | No | No |
| Verificar contacto y consentimiento | Sí | Sí | No |
| Enviar mensajes autorizados | Sí | No | No |
| Estado técnico del bot | Sí | No | Sí |
| Cuentas y auditoría | No | No | Sí |

La matriz describe los permisos implementados en la API. El alta inicial también está permitida a la obstetra en el prototipo. La paciente no tiene cuenta.

## Pruebas

- npm test verifica autorización positiva y negativa de cada operación protegida, ausencia de sesión, hash, fechas, fotos y simulación de Telegram.
- npm run test:integration verifica acceso, contraseña incorrecta, revocación de sesión y los tres perfiles con PostgreSQL.
- npm run build compila API y web.
- La prueba workflow.integration recorre alta de enfermería, consulta de obstetra, reglas, confirmación, cita, recomendación y envío simulado con rechazo de accesos indebidos y duplicados.

Las pruebas de matriz aíslan la autorización del almacenamiento. Quedan pendientes pruebas de extremo a extremo de todas las combinaciones de datos, navegador, bot real, concurrencia y restauración.
