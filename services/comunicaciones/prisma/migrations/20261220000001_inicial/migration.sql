-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "EstadoContacto" AS ENUM ('PENDIENTE_CODIGO', 'VERIFICADO', 'REVOCADO');

-- CreateEnum
CREATE TYPE "Proposito" AS ENUM ('RECORDATORIO', 'RECOMENDACION');

-- CreateEnum
CREATE TYPE "EstadoMensaje" AS ENUM ('PROGRAMADO', 'ENVIADO', 'SIMULADO', 'FALLIDO', 'CANCELADO', 'BLOQUEADO');

-- CreateTable
CREATE TABLE "Contacto" (
    "pacienteId" UUID NOT NULL,
    "chatId" TEXT,
    "estado" "EstadoContacto" NOT NULL DEFAULT 'PENDIENTE_CODIGO',
    "codigoResumen" TEXT,
    "codigoExpira" TIMESTAMP(3),
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "verificadoPor" TEXT,
    "verificadoAt" TIMESTAMP(3),
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contacto_pkey" PRIMARY KEY ("pacienteId")
);

-- CreateTable
CREATE TABLE "EnlaceVinculacion" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "pacienteId" UUID NOT NULL,
    "creadoPor" TEXT NOT NULL,
    "expiraAt" TIMESTAMP(3) NOT NULL,
    "usadoAt" TIMESTAMP(3),
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnlaceVinculacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consentimiento" (
    "id" UUID NOT NULL,
    "pacienteId" UUID NOT NULL,
    "proposito" "Proposito" NOT NULL,
    "otorgadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revocadoAt" TIMESTAMP(3),
    "origen" TEXT NOT NULL,
    "registradoPor" TEXT NOT NULL,

    CONSTRAINT "Consentimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mensaje" (
    "id" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "pacienteId" UUID NOT NULL,
    "proposito" "Proposito" NOT NULL,
    "texto" TEXT NOT NULL,
    "programadoPara" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoMensaje" NOT NULL DEFAULT 'PROGRAMADO',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "proximoIntento" TIMESTAMP(3),
    "resultado" TEXT,
    "enviadoAt" TIMESTAMP(3),
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Mensaje_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditoriaComunicaciones" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "actorNombre" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "resumen" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditoriaComunicaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Contacto_chatId_key" ON "Contacto"("chatId");

-- CreateIndex
CREATE UNIQUE INDEX "EnlaceVinculacion_tokenHash_key" ON "EnlaceVinculacion"("tokenHash");

-- CreateIndex
CREATE INDEX "Consentimiento_pacienteId_proposito_idx" ON "Consentimiento"("pacienteId", "proposito");

-- CreateIndex
CREATE UNIQUE INDEX "Mensaje_clave_key" ON "Mensaje"("clave");

-- CreateIndex
CREATE INDEX "Mensaje_estado_programadoPara_idx" ON "Mensaje"("estado", "programadoPara");

-- CreateIndex
CREATE INDEX "Mensaje_pacienteId_idx" ON "Mensaje"("pacienteId");

-- CreateIndex
CREATE INDEX "AuditoriaComunicaciones_creadoAt_idx" ON "AuditoriaComunicaciones"("creadoAt");

