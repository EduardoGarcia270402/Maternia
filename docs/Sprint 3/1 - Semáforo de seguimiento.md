# Semáforo de seguimiento

La API calcula verde para fechas posteriores al umbral de aviso, amarillo desde el umbral hasta el día de control y rojo para fechas anteriores. El día se compara en UTC. El color expresa tiempo, nunca gravedad clínica. Se muestra la versión de regla y se requiere confirmación de la obstetra.

Las reglas de planificación deben coincidir con el método del episodio. Los intervalos requieren validación profesional. Las pruebas unitarias cubren límites de fecha y veinte escenarios sintéticos existentes. Falta validación clínica y de concurrencia.
