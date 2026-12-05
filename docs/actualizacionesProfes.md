# Comentarios de los profesores en el PR #88

Fecha: 3 de diciembre de 2026, actualizado el 4 de diciembre. Rama: `modificaciones-profe` (ya mergeada en `main` con el PR #89). PR: [#88](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/88).

Los revisores **aotaduy** y **joel-arnold** dejaron 28 comentarios: 19 de frontend y 9 de backend. Antes de esta revisión, 8 estaban resueltos, 16 parcialmente y 4 no se habían resuelto. El patrón se repitió: se corregía solo el archivo señalado y el mismo problema quedaba en el resto del proyecto. Además, el cambio a JWT abrió un agujero de seguridad (secreto por defecto y tokens falsificables).

**Estado al 4/12/2026: todos los comentarios figuran como hechos.** Los últimos parciales (formularios por ruta en Personajes y Tiendas, estilos inline de las páginas grandes) se completaron en el commit `f9dc89e` de Franco («correcciones finales PR #88»). Esos cambios se registran según el commit y los archivos que toca; no se revisaron en detalle.

## Frontend

| # | Archivo | Comentario del profesor | Estado antes | Qué se hizo | Commit |
| --- | --- | --- | --- | --- | --- |
| 1 | `classes.css` | Unificar CSS repetido con clases genéricas | Parcial | `.clase-header` y `.personaje-header` unificadas en `.entity-header` | `a41aef6` |
| 2 | `ClassForm.tsx` | zod en el front y errores por campo | Parcial (solo ClassForm) | zod y errores por campo también en `UserForm`, `ItemForm` y tiendas | `0e95f68` |
| 3 | `ClassList.tsx` | No usar `alert` ni `confirm` nativos | Parcial (quedaban 6 `confirm` y 1 `alert`) | Todos reemplazados por `Modal` y `NoticeModal` | `0e95f68` |
| 4 | `ClassList.tsx` | No mezclar estilos inline con clases | Parcial | Estilo pasado a clase; estilos inline de las páginas grandes movidos a archivos `.inline.css` | `a41aef6`, `f9dc89e` |
| 5 | `ItemDetail.tsx` | Exports nombrados, sin `export default` | Parcial (31 archivos) | 0 `export default` | `0e95f68` |
| 6 | `ItemForm.tsx` | No usar `JSON.stringify` como key | Parcial (`UserForm` igual) | Key por id | `0e95f68` |
| 7 | `LoginPage.tsx` | Extraer íconos | Resuelto | — | — |
| 8 | `ClassesPage.tsx` | Rutas distintas para vista y formulario | Parcial (estado `vista` sincronizado con un efecto) | Vista derivada de la ruta en Clases y Objetos; Personajes, Tiendas, Clases y Objetos con páginas de formulario propias (`CharacterFormPage`, `ShopFormPage`, `ClassFormPage`, `ItemFormPage`) | `0e95f68`, `f9dc89e` |
| 9 | `ClassesPage.tsx` | Eventos con React, no listeners globales | Parcial (unos 9 globales) | Reemplazados por `onKeyDown`; los globales legítimos quedan comentados | `0e95f68` |
| 10 | `ProfilesPage.tsx` | Estilos inline en variables | Resuelto | — | — |
| 11 | `api.ts` | No mezclar `async/await` con `.then/.catch` | Parcial | `async/await` en `api` y en las páginas de carga | `96fd08a` |
| 12 | `RegisterPage.tsx` | Adoptar Prettier | Parcial (formateado a mano) | Prettier en todo el repo y chequeo en CI | `b2ca940` |
| 13 | `UserContext.tsx` | No tener todos los usuarios en memoria | No resuelto (y con regresión) | El contexto guarda solo la sesión; las listas se cargan donde se usan | `96fd08a` |
| 14 | `UserContext.tsx` | Formatear el Provider | Resuelto | — | — |
| 15 | `items.css` | Sombras en variables | No resuelto | Variables `--shadow-*` | `a41aef6` |
| 16 | `PurchaseItemForm.tsx` | Pasar estilos inline a clases | Resuelto | — | — |
| 17 | `CharacterDetail.tsx` | Abstraer props repetidas en una interfaz | Parcial | `partidas` tipada con la interfaz `Partida`; `CharacterDetail` reestructurado | `0e95f68`, `f9dc89e` |
| 18 | `CharacterList.tsx` | No usar `as any` | Resuelto | Regla de lint que prohíbe `any` | `b2ca940` |
| 19 | `SessionsPage.tsx` | Cargar por demanda | Parcial (con 2 bugs) | Filtro de visibilidad y columnas corregidos | `96fd08a` |

## Backend

| # | Archivo | Comentario del profesor | Estado antes | Qué se hizo | Commit |
| --- | --- | --- | --- | --- | --- |
| 1 | `game.routes.ts` | Lógica y BD fuera de las rutas; falta controlador | Resuelto | — | — |
| 2 | `game.routes.ts` | Formatear el archivo | Resuelto | Prettier en todo el código | `b2ca940` |
| 3 | `game.routes.ts` | No abreviar nombres | Parcial | Nombres completos en controllers, routes y services | `a57abdf`, `428b1b4` |
| 4 | `class.routes.ts` | No usar `any` | Parcial (37 en 7 routers) | 0 `any` en producción | `a57abdf` |
| 5 | Controller de personaje y de anfitrión | `getId` repetido (DRY) | Parcial (3 versiones) | Un solo parser `routeId` | `a57abdf` |
| 6 | `match.service.ts` | N+1 en `deleteMatch` | Resuelto | Además se eliminaron otros N+1 (`host.getAll`, `completeMission`, etc.) | `428b1b4` |
| 7 | `game.service.ts` | Modelar las recompensas | No resuelto (JSON en la descripción) | Reparto derivado: total / participantes en los atributos de la misión; `@OneToMany Sesion.misiones` | `e62484b` |
| 8 | `match.controller.ts` | Centralizar errores | No resuelto | Un único middleware; controllers sin `try/catch` | `a57abdf` |
| 9 | `auth.ts` | Usar JWT | Parcial (secreto por defecto, tokens falsificables) | `JWT_SECRET` obligatorio, claim obligatorio, cookie `httpOnly` | `46d6533` |

## Decisión sobre recompensas

La misión es una entidad débil de la sesión: no tiene sentido sin ella. Por eso su recompensa se identifica por la clave de la misión (sesión y misión), y no por un JSON escrito en la descripción.

- El reparto se deriva: parte entera de `total / participantes`.
- El monto por jugador se guarda en `dineroOtorgadoAJugadores` y `xpOtorgadoJugadores`, en `Mission.entity.ts`.
- La migración `SQL/migracion_recompensas_derivadas.sql` es idempotente y pasa las recompensas guardadas en texto a las columnas.
- El diagrama `docs/DER_NEW.png` debe mostrar la relación 1:N entre sesión y misión.

## Lecciones

1. Un comentario sobre un archivo señala un patrón de todo el proyecto. Buscar el mismo problema en el resto antes de cerrar.
2. Mover código no es resolverlo. DRY significa una sola forma, no dos copias en otro archivo.
3. Un secreto con valor por defecto no es un secreto.
4. Un dato con relaciones va en el modelo, no serializado en texto.
5. Antes de pedir revisión, probar el login nuevo y recargar la página (F5).

## Pendientes

Hecho:

- Rama pusheada y mergeada en `main` (PR #89), con `JWT_SECRET` cargada en Render.
- Migración de recompensas: revisada en producción, no hacía falta aplicarla (ver `docs/migracionRender.md`).
- Sesiones y misiones filtradas por participante en el backend, y `/api/auth` en capas (PR #90).
- Formularios por ruta en Personajes y Tiendas, y estilos inline de las páginas grandes (`f9dc89e`).
- API externa: donaciones con Mercado Pago y cotización con DolarAPI (`f9dc89e`, explicado en `docs/roadmaps.html#apis`).

Queda:

- Actualizar `docs/DER_NEW.png` (sesión–misión 1:N y la tabla `donaciones`).
- Confirmar que `MERCADOPAGO_ACCESS_TOKEN` está cargada en Render: sin ella, las donaciones se aprueban en modo simulación.
- `GET /personajes` y `GET /objetos` devuelven datos de personajes e inventarios ajenos.
- Paginación y filtros en `/partidas`.
- Usar Node 24. Con Node 26 fallan 4 tests de `ThemeContext` por el `localStorage` de Node.

## Verificación

| Suite | Resultado |
| --- | --- |
| Backend | 133/133 (después del PR #90) |
| Frontend | 130/130 |
| Integración PostgreSQL | 23/23 (Node 24) |
