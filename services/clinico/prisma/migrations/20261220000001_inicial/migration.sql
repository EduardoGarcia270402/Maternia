-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('CEDULA', 'PASAPORTE');

-- CreateEnum
CREATE TYPE "MotivoIngreso" AS ENUM ('EMBARAZO', 'PLANIFICACION');

-- CreateEnum
CREATE TYPE "TipoEpisodio" AS ENUM ('EMBARAZO', 'PLANIFICACION');

-- CreateEnum
CREATE TYPE "EstadoEpisodio" AS ENUM ('ACTIVO', 'CERRADO');

-- CreateEnum
CREATE TYPE "EstadoEvento" AS ENUM ('VIGENTE', 'CONFIRMADO', 'CUMPLIDO', 'ANULADO', 'REEMPLAZADO');

-- CreateEnum
CREATE TYPE "EstadoCita" AS ENUM ('CONFIRMADA', 'ATENDIDA', 'NO_ASISTIO', 'REPROGRAMADA', 'ANULADA');

-- CreateEnum
CREATE TYPE "EstadoRecomendacion" AS ENUM ('INTERNA', 'AUTORIZADA');

-- CreateEnum
CREATE TYPE "EstadoOutbox" AS ENUM ('PENDIENTE', 'ENVIADO', 'FALLIDO');

-- CreateEnum
CREATE TYPE "TipoCatalogo" AS ENUM ('ANTECEDENTE_PERSONAL', 'ANTECEDENTE_FAMILIAR', 'METODO_PLANIFICACION', 'MOTIVO_CONSULTA', 'CIERRE_EMBARAZO', 'CIERRE_PLANIFICACION');

-- CreateTable
CREATE TABLE "Paciente" (
    "id" UUID NOT NULL,
    "numeroHistoria" TEXT NOT NULL,
    "tipoDocumento" "TipoDocumento" NOT NULL,
    "documento" TEXT NOT NULL,
    "nombres" TEXT NOT NULL,
    "apellidos" TEXT NOT NULL,
    "fechaNacimiento" DATE NOT NULL,
    "telefono" TEXT,
    "foto" TEXT,
    "consentimientoAt" TIMESTAMP(3) NOT NULL,
    "consentimientoVersion" TEXT NOT NULL,
    "consentimientoPorId" UUID NOT NULL,
    "consentimientoPor" TEXT NOT NULL,
    "creadoPorId" UUID NOT NULL,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Paciente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Antecedentes" (
    "pacienteId" UUID NOT NULL,
    "motivoIngreso" "MotivoIngreso" NOT NULL,
    "gestas" INTEGER NOT NULL,
    "partos" INTEGER NOT NULL,
    "cesareas" INTEGER NOT NULL,
    "abortos" INTEGER NOT NULL,
    "fum" DATE,
    "grupoSanguineo" TEXT,
    "personales" TEXT[],
    "familiares" TEXT[],
    "alergias" TEXT NOT NULL,
    "observaciones" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Antecedentes_pkey" PRIMARY KEY ("pacienteId")
);

-- CreateTable
CREATE TABLE "Episodio" (
    "id" UUID NOT NULL,
    "pacienteId" UUID NOT NULL,
    "tipo" "TipoEpisodio" NOT NULL,
    "estado" "EstadoEpisodio" NOT NULL DEFAULT 'ACTIVO',
    "inicio" DATE NOT NULL,
    "fum" DATE,
    "metodo" TEXT,
    "cierreMotivo" TEXT,
    "cierreFecha" DATE,
    "cierrePor" TEXT,
    "creadoPor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Episodio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consulta" (
    "id" UUID NOT NULL,
    "pacienteId" UUID NOT NULL,
    "episodioId" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "motivo" TEXT NOT NULL,
    "notas" TEXT NOT NULL,
    "autorId" UUID NOT NULL,
    "autor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Consulta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Correccion" (
    "id" UUID NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" UUID NOT NULL,
    "campo" TEXT NOT NULL,
    "anterior" JSONB NOT NULL,
    "nuevo" JSONB NOT NULL,
    "motivo" TEXT NOT NULL,
    "autorId" UUID NOT NULL,
    "autor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Correccion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recomendacion" (
    "id" UUID NOT NULL,
    "consultaId" UUID NOT NULL,
    "texto" TEXT NOT NULL,
    "estado" "EstadoRecomendacion" NOT NULL DEFAULT 'INTERNA',
    "autorizadaPor" TEXT,
    "autorizadaAt" TIMESTAMP(3),
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Recomendacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Regla" (
    "id" UUID NOT NULL,
    "tipo" "TipoEpisodio" NOT NULL,
    "metodo" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL,
    "intervaloDias" INTEGER NOT NULL,
    "avisoDias" INTEGER NOT NULL,
    "antelacionDias" INTEGER NOT NULL,
    "vigenteDesde" DATE NOT NULL,
    "vigenteHasta" DATE,
    "casos" JSONB NOT NULL DEFAULT '[]',
    "esDemostracion" BOOLEAN NOT NULL DEFAULT false,
    "creadaPorId" UUID NOT NULL,
    "creadaPor" TEXT NOT NULL,
    "creadaAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Regla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoSeguimiento" (
    "id" UUID NOT NULL,
    "episodioId" UUID NOT NULL,
    "reglaId" UUID NOT NULL,
    "fechaReferencia" DATE NOT NULL,
    "fechaClinica" DATE NOT NULL,
    "fechaAviso" DATE NOT NULL,
    "estado" "EstadoEvento" NOT NULL DEFAULT 'VIGENTE',
    "confirmadoPor" TEXT,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoSeguimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cita" (
    "id" UUID NOT NULL,
    "pacienteId" UUID NOT NULL,
    "eventoId" UUID,
    "fecha" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoCita" NOT NULL DEFAULT 'CONFIRMADA',
    "motivoCambio" TEXT,
    "reemplazaId" UUID,
    "autorId" UUID NOT NULL,
    "autor" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cita_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Outbox" (
    "id" UUID NOT NULL,
    "operacion" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "estado" "EstadoOutbox" NOT NULL DEFAULT 'PENDIENTE',
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "proximoIntento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoError" TEXT,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "procesadoAt" TIMESTAMP(3),

    CONSTRAINT "Outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Catalogo" (
    "id" UUID NOT NULL,
    "tipo" "TipoCatalogo" NOT NULL,
    "codigo" TEXT NOT NULL,
    "etiqueta" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Catalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditoriaClinica" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "actorNombre" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "resumen" TEXT NOT NULL,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditoriaClinica_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Paciente_numeroHistoria_key" ON "Paciente"("numeroHistoria");

-- CreateIndex
CREATE INDEX "Paciente_apellidos_nombres_idx" ON "Paciente"("apellidos", "nombres");

-- CreateIndex
CREATE UNIQUE INDEX "Paciente_tipoDocumento_documento_key" ON "Paciente"("tipoDocumento", "documento");

-- CreateIndex
CREATE INDEX "Episodio_pacienteId_estado_idx" ON "Episodio"("pacienteId", "estado");

-- CreateIndex
CREATE INDEX "Consulta_pacienteId_fecha_idx" ON "Consulta"("pacienteId", "fecha");

-- CreateIndex
CREATE INDEX "Correccion_entidad_entidadId_idx" ON "Correccion"("entidad", "entidadId");

-- CreateIndex
CREATE UNIQUE INDEX "Regla_tipo_metodo_version_key" ON "Regla"("tipo", "metodo", "version");

-- CreateIndex
CREATE INDEX "EventoSeguimiento_estado_fechaClinica_idx" ON "EventoSeguimiento"("estado", "fechaClinica");

-- CreateIndex
CREATE UNIQUE INDEX "EventoSeguimiento_episodioId_reglaId_fechaReferencia_key" ON "EventoSeguimiento"("episodioId", "reglaId", "fechaReferencia");

-- CreateIndex
CREATE INDEX "Cita_fecha_estado_idx" ON "Cita"("fecha", "estado");

-- CreateIndex
CREATE INDEX "Outbox_estado_proximoIntento_idx" ON "Outbox"("estado", "proximoIntento");

-- CreateIndex
CREATE UNIQUE INDEX "Catalogo_tipo_codigo_key" ON "Catalogo"("tipo", "codigo");

-- CreateIndex
CREATE INDEX "AuditoriaClinica_creadoAt_idx" ON "AuditoriaClinica"("creadoAt");

-- AddForeignKey
ALTER TABLE "Antecedentes" ADD CONSTRAINT "Antecedentes_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Episodio" ADD CONSTRAINT "Episodio_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consulta" ADD CONSTRAINT "Consulta_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consulta" ADD CONSTRAINT "Consulta_episodioId_fkey" FOREIGN KEY ("episodioId") REFERENCES "Episodio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recomendacion" ADD CONSTRAINT "Recomendacion_consultaId_fkey" FOREIGN KEY ("consultaId") REFERENCES "Consulta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoSeguimiento" ADD CONSTRAINT "EventoSeguimiento_episodioId_fkey" FOREIGN KEY ("episodioId") REFERENCES "Episodio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoSeguimiento" ADD CONSTRAINT "EventoSeguimiento_reglaId_fkey" FOREIGN KEY ("reglaId") REFERENCES "Regla"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cita" ADD CONSTRAINT "Cita_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "EventoSeguimiento"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Número de historia clínica correlativo (HC-000001), generado por la base.
CREATE SEQUENCE "historia_seq" START 1;

-- RN-09: una paciente tiene como máximo un episodio activo (garantizado por la base de datos).
CREATE UNIQUE INDEX "episodio_activo_unico" ON "Episodio"("pacienteId") WHERE "estado" = 'ACTIVO';
