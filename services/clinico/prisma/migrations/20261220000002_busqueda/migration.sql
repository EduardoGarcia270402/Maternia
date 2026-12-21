-- Búsqueda sin tildes ni mayúsculas (la aplicación la mantiene al crear y corregir).
ALTER TABLE "Paciente" ADD COLUMN "busqueda" TEXT NOT NULL DEFAULT '';
