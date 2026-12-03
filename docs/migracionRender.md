# Pasos para desplegar el PR #89 en Render

> **Estado al 3/12/2026: hecho.** `JWT_SECRET` cargada en Render, PR #89 mergeado y desplegado. La
> migración de recompensas se aplicó en Supabase (en una transacción, con backup y chequeos) y **no
> cambió filas**: había 0 marcadores `RECOMPENSAS` y las 5 misiones completadas ya tenían el monto
> por jugador correcto (una de ellas, completada después del deploy, confirmó el reparto derivado:
> 10000 de oro entre 2 → 5000). Queda pendiente borrar el backup en unos días:
> `DROP TABLE misiones_backup_20261203;`

Para quien administra el servicio de Render y la base de Supabase. Lleva unos 15 minutos.

El PR #89 (`modificaciones-profe` → `main`) trae las correcciones de la revisión de los profesores
(ver [actualizacionesProfes.md](actualizacionesProfes.md)). Mientras no se mergee, producción sigue
igual. Hay dos cambios que necesitan una acción manual:

- **JWT:** el backend nuevo **no arranca** si falta la variable `JWT_SECRET`.
- **Recompensas:** las misiones ya completadas tienen un JSON viejo dentro de la descripción que hay
  que limpiar una sola vez con un script SQL.

El orden importa: variable → merge → deploy → migración.

## 1. Antes del merge: cargar `JWT_SECRET`

- [ ] Generar el secreto en una terminal con Node:

  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

  No pegarlo en el repo, en el grupo ni en issues: quien lo tenga puede firmar tokens válidos.

- [ ] Render → servicio del backend → **Environment** → **Add Environment Variable**
  - Key: `JWT_SECRET`
  - Value: el valor generado
- [ ] **Save Changes**. Render redespliega el código actual de `main`, que ignora esta variable: no
  cambia nada todavía.
- [ ] En **Settings → Build & Deploy**, confirmar que la rama es `main` y que *Auto-Deploy* está
  activo. Si no lo está, el paso 3 hay que dispararlo a mano (*Manual Deploy → Deploy latest commit*).

## 2. Mergear el PR #89

- [ ] Revisar el PR en GitHub y mergearlo a `main`.

## 3. Verificar el deploy

- [ ] Render → **Logs**: el deploy termina sin el error
  `Falta la variable de entorno JWT_SECRET`.
- [ ] Abrir https://gestor-de-turnos-para-partidas-de-juegos.onrender.com e iniciar sesión.
  Todas las sesiones anteriores se cierran: **todos tienen que volver a loguearse**. Es esperable.

## 4. Migración de recompensas en Supabase

Se corre **después** del deploy. Si se corre antes, el código viejo podría volver a escribir el JSON
al completar una misión.

- [ ] Supabase → proyecto → **SQL Editor** → **New query**.
- [ ] Hacer una copia de la tabla por las dudas:

  ```sql
  CREATE TABLE misiones_backup_20261203 AS SELECT * FROM misiones;
  ```

- [ ] Pegar el contenido de [`SQL/migracion_recompensas_derivadas.sql`](../SQL/migracion_recompensas_derivadas.sql)
  y **Run**. Se puede correr más de una vez sin efectos extra.
- [ ] Comprobar que no quedó ningún marcador (tiene que dar `0`):

  ```sql
  SELECT COUNT(*) FROM misiones WHERE descripcion LIKE '%<!--RECOMPENSAS:%';
  ```

- [ ] Si todo está bien, borrar la copia unos días después:
  `DROP TABLE misiones_backup_20261203;`

## 5. Prueba rápida en producción

- [ ] Login y logout.
- [ ] Dashboard: muestra la cantidad de usuarios (antes del arreglo mostraba 0 después del login).
- [ ] Sesiones: un jugador ve solo las sesiones de sus partidas.
- [ ] Misiones: completar una misión de una sesión en curso. Cada participante recibe
  `dineroTotal / participantes` de oro y `xpTotal / participantes` de XP (parte entera).

## Si algo sale mal

- **El backend no arranca:** casi seguro falta `JWT_SECRET` o tiene espacios. Revisarla en
  *Environment* y guardar de nuevo.
- **Volver a la versión anterior:** Render → **Events/Deploys** → deploy anterior → **Rollback**.
  Después, en GitHub, *Revert* del merge del PR #89 para que el próximo deploy no lo vuelva a traer.
- **Restaurar las misiones:** la migración cambia solo `descripcion`, `dineroOtorgadoAJugadores`
  y `xpOtorgadoJugadores`. Para volver atrás:

  ```sql
  UPDATE misiones AS m
  SET descripcion = b.descripcion,
      "dineroOtorgadoAJugadores" = b."dineroOtorgadoAJugadores",
      "xpOtorgadoJugadores" = b."xpOtorgadoJugadores"
  FROM misiones_backup_20261203 AS b
  WHERE m."idPartida" = b."idPartida" AND m."numSesion" = b."numSesion"
    AND m."numMision" = b."numMision";
  ```
