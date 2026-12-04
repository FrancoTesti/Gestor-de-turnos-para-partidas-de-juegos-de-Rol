-- Migración idempotente (PostgreSQL / Supabase): módulo de donaciones con Mercado Pago y títulos de donador.

BEGIN;

ALTER TABLE "usuarios"
  ADD COLUMN IF NOT EXISTS "tituloDonador" VARCHAR(30) NULL;

CREATE TABLE IF NOT EXISTS "donaciones" (
  "idDonacion" SERIAL PRIMARY KEY,
  "idUsuario" INTEGER NOT NULL REFERENCES "usuarios" ("idUsuario") ON UPDATE CASCADE ON DELETE CASCADE,
  "monto" DOUBLE PRECISION NOT NULL CHECK ("monto" > 0),
  "esAnonima" BOOLEAN NOT NULL DEFAULT FALSE,
  "estado" VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  "mercadoPagoPreferenceId" VARCHAR(120) NULL,
  "mercadoPagoPaymentId" VARCHAR(120) NULL UNIQUE,
  "mensaje" VARCHAR(300) NOT NULL DEFAULT '',
  "fecha" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "idx_donaciones_usuario_estado"
  ON "donaciones" ("idUsuario", "estado");

CREATE INDEX IF NOT EXISTS "idx_donaciones_publicas"
  ON "donaciones" ("estado", "esAnonima", "fecha" DESC);

COMMIT;
