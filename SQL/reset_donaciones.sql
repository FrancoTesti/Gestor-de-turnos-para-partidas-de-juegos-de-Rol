-- Reinicia las donaciones de prueba y limpia los títulos asignados para arrancar la meta de US$ 500 desde cero.
-- Ejecutar en Supabase -> SQL Editor solo cuando quieras vaciar los registros de prueba.

BEGIN;

TRUNCATE TABLE "donaciones" RESTART IDENTITY;

UPDATE "usuarios"
SET "tituloDonador" = NULL
WHERE "tituloDonador" IS NOT NULL;

COMMIT;
