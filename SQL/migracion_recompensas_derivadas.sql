-- Migración única (PostgreSQL / Supabase): recompensas de misión derivadas.
--
-- Antes, el reparto por personaje se guardaba como JSON dentro de la descripción de la misión
-- ("\n<!--RECOMPENSAS:[...]-->") y dineroOtorgadoAJugadores / xpOtorgadoJugadores guardaban la suma.
-- Ahora el reparto es derivado: cada participante recibe la parte entera de total / participantes,
-- y esos dos atributos guardan el monto por jugador. No cambia ninguna tabla.
--
-- Ejecutar una sola vez, después de desplegar el backend nuevo. Es idempotente.

BEGIN;

-- 1. Quitar el marcador JSON de las descripciones.
UPDATE misiones
SET descripcion = regexp_replace(descripcion, E'\\n<!--RECOMPENSAS:.*-->$', '')
WHERE descripcion LIKE E'%\n<!--RECOMPENSAS:%';

-- 2. Misiones completadas: pasar de "suma otorgada" a "monto por jugador".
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

COMMIT;
