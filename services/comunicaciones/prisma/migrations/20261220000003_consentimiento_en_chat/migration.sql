-- La paciente acepta ella misma dentro de Telegram: ya no hay código que dictar.
ALTER TYPE "EstadoContacto" RENAME VALUE 'PENDIENTE_CODIGO' TO 'PENDIENTE_ACEPTACION';
ALTER TABLE "Contacto" ALTER COLUMN "estado" SET DEFAULT 'PENDIENTE_ACEPTACION';
ALTER TABLE "Contacto" DROP COLUMN "codigoResumen", DROP COLUMN "codigoExpira", DROP COLUMN "intentos";
ALTER TABLE "Consentimiento" ADD COLUMN "textoVersion" TEXT NOT NULL DEFAULT '';
