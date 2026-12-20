# Interfaz y usabilidad

## Marco de referencia

- ISO 9241-210: diseño centrado en las personas. El diseño parte de las tareas de cada rol y se revisa con ellas.
- ISO 9241-110 (principios de interacción) como lista de revisión de cada pantalla.
- ISO/IEC 25010: atributos de usabilidad del producto (adecuación, aprendizaje, operabilidad, protección frente a errores, accesibilidad). Los nombres exactos de las subcaracterísticas cambian entre la edición 2011 y la 2023; hay que confirmarlos antes de citarlos en el informe.
- WCAG 2.2 nivel AA como criterio de accesibilidad.

## Cómo se aplicó

| Principio | Decisión en la interfaz |
|---|---|
| Adecuación a la tarea | La navegación sigue la jornada: inicio con las citas del día, búsqueda, ficha con pestañas, consulta en una pantalla. Los módulos técnicos (episodio, regla, contacto) desaparecieron del menú |
| Autodescripción | La cabecera de la ficha muestra siempre nombre, historia, edad, episodio con semanas de gestación, próxima cita y estado de Telegram. Cada lista vacía explica qué hacer |
| Conformidad con las expectativas | Vocabulario del consultorio (FUM, gestas, control prenatal), fechas en hora de Ecuador, ningún UUID ni valor interno (`VIGENTE`, `ROJO`) en pantalla |
| Facilidad de aprendizaje | Mismo patrón de tarjetas, formularios y diálogos en todos los roles. Asistente de cinco pasos para el registro |
| Controlabilidad | Botones «Atrás», diálogos que se cierran con Escape, cancelar en cada formulario |
| Robustez ante errores | Selectores en lugar de texto libre, validación al avanzar con el error junto al campo, validación cruzada de la fórmula obstétrica, confirmación para lo que no se deshace (suspender, cerrar episodio, revocar consentimiento, anular cita) |
| Accesibilidad (WCAG 2.2 AA) | Etiqueta asociada a cada campo, errores anunciados (`role="alert"`), avisos con `aria-live`, foco visible, enlace «Saltar al contenido», navegación completa por teclado, diálogos nativos `<dialog>`, objetivos táctiles de 36 a 44 px (WCAG 2.2 pide 24 px como mínimo), color nunca como única señal (el semáforo lleva texto), preferencia de movimiento reducido. Contraste calculado: el texto más bajo mide 5,72:1 (mínimo AA 4,5:1) y el borde de los campos 3,09:1 (mínimo 3:1) |
| Diseño adaptable | Menú lateral que pasa a cajón por debajo de 960 px; la ficha no se desborda en tableta (prueba automática) |

## Navegación por rol

- Obstetra: Inicio, Pacientes, Seguimiento, Solicitudes de cuenta, Reglas de seguimiento, Listas de opciones.
- Enfermería: Inicio, Pacientes, Registrar paciente.
- Administrador técnico: Cuentas, Bitácora, Bot de Telegram.

## Evaluación realizada

### Qué se hizo

Dos rondas con agentes de lenguaje (modelo Haiku) que usaron la aplicación real en el navegador interpretando a una obstetra sin conocimientos técnicos. Se les dio una jornada de tareas y se les pidió un informe de confusiones. Esto sirve para detectar problemas evidentes de redacción y de flujo. No sustituye una prueba con personas reales ni produce las métricas que pide RNF-06 (4 de 5 casos sin ayuda) ni el cuestionario SUS. Esas pruebas siguen pendientes.

### Ronda 1: hallazgos y correcciones

| Hallazgo | Corrección |
|---|---|
| La casilla de consentimiento de Telegram venía marcada; al marcarla se desactivaba y quedaba «sin consentimiento» | El consentimiento es un acto explícito: empieza sin marcar y un texto explica qué pasa si no se marca nada |
| La fecha sugerida de la próxima cita venía prellenada y parecía ya acordada | El campo queda vacío; se llena con «Usar la fecha sugerida» y debajo se lee «Se registrará: …» |
| Un control vencido seguía en rojo aunque ya tenía cita, y no decía qué hacer | Si hay cita futura se muestra «Con cita» con el botón «Registrar consulta»; los contadores del inicio excluyen esos controles |
| Al guardar una recomendación autorizada sin Telegram verificado no se sabía si se enviaba | Aviso explícito: «quedó registrada, pero no se enviará…» |
| «Acordar cita» traía una fecha sin explicar | El cuadro explica de dónde sale (fecha del control previsto) y avisa si ya pasó |
| Con un episodio activo no había forma de abrir otro | Texto «¿Cambió la situación?» con el motivo de la regla de un solo episodio y, en planificación, el acceso a «Registrar un embarazo» |
| «Aviso» y «Recordatorio» no se distinguían | Cada campo trae un ejemplo concreto |
| «Probar casos» no resumía el resultado | Línea «X de Y caso(s) coinciden con el cálculo» |
| Avisos viejos visibles al cambiar de pantalla | Se descartan al navegar, salvo el que acaba de confirmar la acción |
| El inicio mostraba «Todo al día» mientras cargaba | Muestra «Cargando…» |

Los cambios se comprobaron con pruebas automáticas, y el recorrido extremo a extremo detectó un efecto secundario de uno de ellos (el aviso de confirmación desaparecía al navegar) que se corrigió.

No se atendió: el formato mm/dd/aaaa de los campos de fecha, que lo decide el navegador según su idioma (un navegador en español de Ecuador muestra dd/mm/aaaa); se agregó la vista previa legible bajo el campo de la cita.

### Ronda 2: verificación y hallazgos nuevos

Una segunda pasada sobre los cambios confirmó que se entienden: el consentimiento explícito, la fecha de «Acordar cita», los ejemplos de aviso y recordatorio, el aviso de lo que no se enviará y el texto de apertura de episodio. Además encontró:

| Hallazgo | Corrección |
|---|---|
| «Usar la fecha sugerida» llenaba el campo de la cita y la dejaba registrada como acordada sin que la paciente la hubiera aceptado | El botón pasó a «Proponer esta fecha a la paciente» y, si hay fecha, hay que marcar «La paciente aceptó esta fecha y hora» para guardar; cualquier cambio de la fecha pide confirmar de nuevo. El recorrido extremo a extremo lo verifica |
| El inicio mostraba un aviso de error y a la vez «Todo al día» | Si la carga falla se muestra «No se pudo cargar el seguimiento» con un botón «Reintentar» |
| La etiqueta «Autorizada para Telegram» no decía que el envío puede estar bloqueado | Ahora dice «Autorizada por la obstetra» y explica que se envía solo con contacto verificado y consentimiento |
| Un control vencido con cita futura no decía que la cita lo cubre | Texto en la fila: «La fecha prevista ya pasó; la cita acordada lo cubre» |
| «Registrar un embarazo» abría un cuadro genérico y el aviso de cierre aparecía al final | El cuadro abre con el tipo elegido y el aviso de cierre de la planificación desde el principio |
| «caso(s)» era jerga | «1 de 1 caso coincide» / «2 de 3 casos coinciden» |

Esa ronda también mostró errores 500 en la primera carga. Coincidieron con una caída de la base de datos provocada al recrear su contenedor, y revelaron que los procesos de fondo (cola de envíos y planificador) tumbaban el servicio cuando la base no respondía. Se corrigió y se agregaron pruebas.

### Ronda 3: prueba manual del equipo (20/12/2026)

| Hallazgo | Cambio |
|---|---|
| Al solicitar una cuenta había que inventar el correo y era fácil repetir uno existente | Con nombres y apellidos escritos aparecen correos libres para tocar (`nombre.apellido`, `n.apellido`, y con número si ya existen). Se puede escribir otro |
| En la tabla de cuentas la columna de estado se desalineaba: dos etiquetas, una de ellas muy larga, y botones que cambiaban de altura | Columnas de ancho fijo, una sola etiqueta de estado y la explicación de la solicitud como nota debajo; acciones alineadas a la derecha |
| Marcar casillas de consentimiento y dictar un código no se sentía realista ni defendible como consentimiento | La paciente escanea el QR, el bot le explica qué recibirá y ella elige con un botón. Quien atiende ya no puede consentir por ella. Ver sección 6.4 del plan |
| No era claro cómo funcionaba el bot ni cómo probarlo | La pantalla del bot explica el recorrido y los pasos para conectarlo con BotFather; un teléfono simulado reproducía el chat (se retiró en la ronda siguiente: el sistema usa solo el bot real) |

### Lo que sigue pendiente de evaluar

- Prueba moderada con enfermería real y con la obstetra, con cinco casos ficticios de registro inicial (RNF-06) y medición del tiempo de la consulta subsecuente (KPI-05).
- Cuestionario SUS.
- Evaluación heurística hecha por dos personas del equipo con la lista de la tabla anterior.
- Revisión con lector de pantalla y solo teclado: se diseñó para ello y hay pruebas de etiquetas y roles, pero no se probó con tecnología de asistencia.
