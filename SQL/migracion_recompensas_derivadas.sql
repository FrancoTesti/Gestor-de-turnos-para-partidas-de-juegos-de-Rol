-- Migración única (PostgreSQL / Supabase): recompensas de misión derivadas.
--
-- Antes, el reparto por personaje se guardaba como JSON dentro de la descripción de la misión
-- ("\n<!--RECOMPENSAS:[...]-->") y dineroOtorgadoAJugadores / xpOtorgadoJugadores guardaban la suma.
-- Ahora el reparto es derivado: cada participante recibe la parte entera de total / participantes,
-- y esos dos atributos guardan el monto por jugador. No cambia ninguna tabla.
--
-- Todo corre en una sola transacción: en PostgreSQL el DDL también es transaccional, así que si un
-- chequeo falla se deshace todo, backup incluido. Pegar el script completo y ejecutarlo una vez,
-- sin texto seleccionado (el SQL Editor de Supabase corre solo la selección).
--
-- Revisado en producción el 3/12/2026: no se aplicó porque no hacía falta (0 marcadores y montos
-- ya correctos, ver docs/migracionRender.md). Queda para bases con datos anteriores al PR #89.

BEGIN;

-- 1. Backup (se deshace si algo falla más abajo). Restaurar: ver docs/migracionRender.md.
CREATE TABLE misiones_backup_20261203 AS SELECT * FROM misiones;

-- 2. Quitar el marcador JSON de las descripciones.
UPDATE misiones
SET descripcion = regexp_replace(descripcion, E'\\n<!--RECOMPENSAS:.*-->$', '')
WHERE descripcion LIKE E'%\n<!--RECOMPENSAS:%';

-- 3. Misiones completadas: monto por jugador = total / participantes.
--    Los personajes ya cobraron en su momento; esto solo alinea el dato con la regla nueva.
UPDATE misiones AS m
SET "dineroOtorgadoAJugadores" = m."dineroTotal" / p.cantidad,
    "xpOtorgadoJugadores" = m."xpTotal" / p.cantidad
FROM (
  SELECT "idPartida", "numSesion", COUNT(*) AS cantidad
  FROM personaje_sesion
  GROUP BY "idPartida", "numSesion"
) AS p
WHERE m.estado = TRUE
  AND p."idPartida" = m."idPartida"
  AND p."numSesion" = m."numSesion";

-- 4. Chequeos: si alguno falla, ROLLBACK automático de todo.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM misiones WHERE descripcion LIKE '%<!--RECOMPENSAS:%') THEN
    RAISE EXCEPTION 'Quedaron marcadores RECOMPENSAS: se deshace todo';
  END IF;
  IF (SELECT COUNT(*) FROM misiones) <> (SELECT COUNT(*) FROM misiones_backup_20261203) THEN
    RAISE EXCEPTION 'La cantidad de misiones cambió: se deshace todo';
  END IF;
END $$;

COMMIT;
