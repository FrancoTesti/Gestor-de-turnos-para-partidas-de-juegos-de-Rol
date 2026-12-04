# Seguimiento de cierre del TP

Última actualización: 15 de septiembre de 2026, sobre `a3ac59e` (todos los PR del grupo fusionados en `main`).
Rama de trabajo actual para cuentas, perfiles y documentación: `ramaEmaIteracion2y3`.

> **Migración a PostgreSQL (7 de octubre de 2026).** Las secciones fechadas en septiembre registran
> corridas hechas contra MySQL, que ocurrieron así y no se reescriben. Desde la rama
> `ImplementacionSupabase` la base es PostgreSQL en Supabase: la evidencia vigente está en la sección
> [Migración a PostgreSQL (Supabase)](#migración-a-postgresql-supabase), y las instrucciones de
> instalación y pruebas de [instalacion.md](instalacion.md) ya reflejan el cambio.

Este archivo registra el cierre de la entrega. Una tarea pendiente no se considera cumplida por la sola presencia de código o por un informe anterior.

## Matriz de requisitos

Cada fila enlaza el requisito de `proposal.md` con dónde está implementado y con qué prueba lo
respalda. «E2E» se refiere a `e2e/autenticacion.spec.ts`; «integración», a
`src/integration/juego.test.ts` (ambos contra PostgreSQL real; hasta septiembre, contra MySQL).

### Alcance mínimo

| Requisito | Implementación | Prueba |
| --- | --- | --- |
| CRUD Usuario | `src/routes/usuario.routes.ts`, `frontend/src/pages/UsersPage.tsx` | `src/tests/usuario.service.test.ts`, `usuario.controller.test.ts`, `usuario.schema.test.ts`, `frontend/.../UsersPage.test.tsx` |
| CRUD Objeto | módulo `objeto`, `frontend/src/components/objetos/` | `src/tests/objeto.compra.test.ts`, `objeto.esunico.test.ts`, E2E |
| CRUD Tienda | módulo `tienda`, `frontend/src/pages/TiendasPage.tsx` | `src/tests/tienda.service.test.ts`, `frontend/.../TiendasPage.test.tsx`, E2E |
| CRUD Misión | `juego.service.ts` + `juego.routes.ts`, `frontend/src/pages/MisionesPage.tsx` | `src/tests/juego.service.test.ts`, `frontend/.../MisionesPage.test.tsx`, integración, E2E |
| CRUD Clase | módulo `clase`, `frontend/src/pages/ClasesPage.tsx` | `frontend/.../CargaPaginas.test.tsx`, E2E |
| CRUD Personaje (depende de Jugador) | módulo `personaje`, `frontend/src/pages/PersonajesPage.tsx` | `frontend/.../CargaPaginas.test.tsx`, integración, E2E |
| CRUD Jugador (depende de Usuario) | módulo `jugador`, `frontend/src/pages/ProfilesPage.tsx` | `frontend/.../ProfilesPage.test.tsx`, E2E |
| CRUD Anfitrión (depende de Usuario) | módulo `anfitrion`, `frontend/src/pages/ProfilesPage.tsx` | `frontend/.../ProfilesPage.test.tsx`, E2E |
| Listado de partidas activas con detalle | `GET /api/partidas/activas`, `ModulePage` con recurso `partidas` | integración, E2E |
| Listado de objetos sugeridos por clase | `GET /api/objetos/sugeridos/:idPersonaje` y `/sugeridos/clase/:idClase` | `src/tests/objeto.esunico.test.ts`, integración |
| Listado de personajes por clase, con filtro que se puede limpiar | `GET /api/personajes?idClase=`, `PersonajesPage.tsx` | `frontend/.../CargaPaginas.test.tsx`, E2E |
| CUU Jugar una sesión | `JuegoService.play/finish`, `SesionesPage.tsx` | `src/tests/juego.service.test.ts`, integración, E2E |
| CUU Gestionar comercialización de objetos | `ObjetoService`, `JuegoService.sell`, `venta.rules.ts` | `objeto.compra.test.ts`, `venta.rules.test.ts`, integración, E2E |
| CUU Realizar misión | `JuegoService.completeMission` | `juego.service.test.ts`, integración, E2E |

### Adicionales para aprobación

| Requisito | Implementación | Prueba |
| --- | --- | --- |
| CRUD Partida | módulo `partida`, `ModulePage` recurso `partidas` | integración, E2E |
| CRUD Sesión | `juego.routes.ts`, `SesionesPage.tsx` | `frontend/.../SesionesPage.test.tsx`, integración, E2E |
| CRUD Inventario | `juego.routes.ts`, `ModulePage` recurso `inventarios` | integración, E2E |
| CUU Gestionar inventario (mover objetos) | `JuegoService.moveObject` | integración, E2E |
| CUU Calificar anfitrión | `JuegoService.rate` | `juego.service.test.ts`, integración, E2E |
| CUU Crear personaje | `PersonajeService` (personaje + inventario en una transacción) | integración, E2E |
| CUU Gestionar partida | `PartidaService`, permisos de `authorizeCrud` | integración, E2E |
| CUU Actualizar usuario | `UsuarioService.actualizarUsuario`, `UsersPage.tsx`, `ProfilesPage.tsx` | `usuario.service.test.ts`, `UsersPage.test.tsx`, `ProfilesPage.test.tsx` |

### Requisitos transversales

| Requisito | Estado | Evidencia |
| --- | --- | --- |
| Autenticación con contraseñas hasheadas y sesión recuperable | Cerrado | `src/tests/auth.cuentas.test.ts`, `seguridad.test.ts`, E2E |
| Permisos comprobados en el servidor, no ocultando botones | Cerrado | `authorizeCrud`, pruebas de integración por rol |
| Transacciones y concurrencia en PostgreSQL | Cerrado | `src/integration/juego.test.ts`, `objeto.compra.test.ts` |
| Integración continua con build, lint y pruebas | Cerrado | `.github/workflows/verificacion.yml` |
| Documentación de instalación, API, modelo y demo | Cerrado | `docs/README.md` y los documentos que enlaza |
| Revisión responsive y de accesibilidad completa | Cerrado | `e2e/responsive.spec.ts` recorre 12 pantallas × 3 anchos y `e2e/accesibilidad.spec.ts` corre axe-core sin violaciones graves. La revisión humana de las capturas está en `evidencia_responsive_revision.md` |
| Alcance adicional voluntario | No iniciado | Decisión del grupo: se priorizó cerrar el alcance de aprobación |

## Cuentas, perfiles y documentación (Emanuel Salomón)

- El registro avisa con un mensaje propio cuando el nickname ya existe, en vez del texto genérico de
  la restricción única, tanto si lo detecta antes de insertar como si la colisión aparece al guardar.
- El registro pide repetir la contraseña y valida longitudes antes de enviar, sin reemplazar la
  validación del servidor.
- Login y registro tienen etiquetas asociadas a cada campo, `autocomplete` y estados de envío.
- «Mis perfiles» muestra los datos de la cuenta, permite editarlos (incluida la contraseña, que
  cierra la sesión) y administra los perfiles de jugador y anfitrión con sus mensajes de error.
- `frontend/src/services/anfitrion.service.ts` estaba vacío: se completó y las pantallas de perfiles
  pasan por los servicios en lugar de armar las rutas a mano.
- Se eliminó `frontend/src/mockData.ts`, que ya no importaba ninguna pantalla y todavía guardaba
  usuarios de prueba con contraseñas en texto plano, junto con el ayudante `simularRetardo`.
- Documentación nueva: índice `docs/README.md`, referencia de API `docs/api.md`, modelo vigente
  `docs/modelo.md`, guion de demostración `docs/demo.md` y despliegue `docs/despliegue.md`.
  `proposal.md` y `README.md` quedaron con enlaces reales y la lista completa de comandos.

### Semana del 17 al 23 de septiembre

Hecho (rama `ramaEmaIteracion4`):

- Datos de demostración reproducibles: `npm run demo:datos` crea `dm_demo`, `jugador_demo`, dos
  clases, dos tiendas y cuatro objetos (uno único) a través de la API. Probado contra una base
  MySQL descartable: la primera ejecución crea todo, la segunda no duplica nada y con el backend
  apagado falla con un mensaje claro. Documentado en [demo.md](demo.md#datos-de-demostración).
- Copia de seguridad y restauración: [respaldo.md](respaldo.md). En septiembre se probó con
  `mysqldump`/`mysql` contra bases descartables (volcado, restauración en otra base y encima de una base
  modificada, con login de `dm_demo` sobre la base restaurada). **Tras la migración el procedimiento pasó a
  `pg_dump`/`psql` y todavía no se verificó**, porque esas herramientas no estaban instaladas.
- `docs/api.md` contrastado contra `src/routes/`, controladores, servicios y validadores: se
  corrigieron 12 diferencias y se agregaron los códigos que faltaban. El detalle está en
  [seguimiento.md](seguimiento.md).
- Defecto corregido: un cuerpo de más de 64 KB respondía 500; ahora responde 413 con un mensaje
  que la pantalla muestra tal cual. Prueba en `src/tests/errores.test.ts`.
- Nuevos [seguimiento.md](seguimiento.md) (funcionalidades y defectos) y [minutas.md](minutas.md)
  (plantilla; las minutas las carga el grupo).

Pendiente, a cargo de una persona:

- Checklist manual de cuentas y perfiles en [pruebas_manuales.md](pruebas_manuales.md).
- Grabar el video siguiendo [demo.md](demo.md) y pegar el enlace acá.
- Registrar las minutas de las reuniones de la semana.

## Enlaces a los PR del grupo

| PR | Autor | Contenido |
| --- | --- | --- |
| [#34](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/34) | Renzo Scollo | Reparación del build del frontend y de la calificación de sesiones en `SessionsPage.tsx` |
| [#33](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/33) | Renzo Scollo | Calidad del frontend, `NotFoundPage`, recorridos E2E y CI |
| [#32](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/32) | Franco Testi (Backend) y Renzo Scollo (Frontend) | Flujo completo de partidas, sesiones y misiones (`game.service.ts`, `SessionsPage`, `MissionsPage`) |
| [#31](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/31) | Franco Testi (Backend) y Octavio Gudiño (Frontend) | Integración de objetos, compra, venta y movimiento de inventarios |
| [#30](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/30) | Renzo Scollo | Corrección de la compilación del frontend y pantallas de turnos |
| [#29](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/29) | Octavio Gudiño | Interfaces y pantallas frontend de objetos, tiendas, compra, venta e inventarios (`ShopsPage`, `ItemsPage`, `ModulePage`) |
| [#28](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/28) | Alejandro Ciesco (Backend) y Octavio Gudiño (Frontend) | Modelo ORM y módulos de clases, tiendas y personajes (`class.*`, `shop.*`, `character.*`) |
| [#27](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/27) | Franco Testi | Motor backend de partidas, sesiones, participantes y calificación del anfitrión |
| [#26](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/26) y [#25](https://github.com/FrancoTesti/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/pull/25) | Emanuel Salomón (Backend) y Renzo Scollo (Frontend) | Autenticación (`scrypt`, cookies `HttpOnly`), permisos (`authorization.ts`), contexto y pantallas conectadas |


Al abrir un PR nuevo hay que sumarlo a esta tabla.

## Automatización

`.github/workflows/verificacion.yml` ejecuta compilación, tests y lint del frontend, además de compilación, tests unitarios e integración del backend contra un servicio PostgreSQL (`postgres:17`, sin SSL, con `DB_SSL=false`; hasta septiembre fue `mysql:8.4`). La base del servicio CI es efímera; la suite crea y elimina exclusivamente su propio esquema aleatorio. **El workflow con PostgreSQL todavía no se ejecutó en GitHub Actions**: hasta la primera corrida verde, la evidencia citada abajo corresponde al workflow anterior. La contraseña declarada en el workflow pertenece solo a ese servicio de prueba.

La ejecución [Actions 34906172625](https://github.com/RenzoScollo/Gestor-de-turnos-para-partidas-de-juegos-de-Rol/actions/runs/34906172625) aprobó los dos trabajos completos: el de frontend compiló, ejecutó lint y las 52 pruebas; el de backend compiló, ejecutó las 76 pruebas unitarias, las 19 de integración MySQL y los recorridos E2E en Chromium. Las acciones del workflow se actualizaron a las versiones con soporte de Node 24, por lo que ya no aparece la deprecación de Node 20.

El árbol del repositorio tenía un enlace de submodule `temp_repo` sin entrada en `.gitmodules`, así que la limpieza del checkout informaba `fatal: No url found for submodule path 'temp_repo'`. No rompía ninguna etapa, pero impedía clonar con submodules. Se eliminó el enlace porque no tiene URL, no tiene contenido y ningún archivo del proyecto lo referencia.

## Reparación del main tras los merges del 14/9

La combinación de los PR #31, #32 y #33 dejó `main` sin compilar. La reparación corrigió:

- Importaciones de tipos en `MisionesPage.tsx` y `SesionesPage.tsx`, que `verbatimModuleSyntax` rechazaba y que en el navegador impedían cargar la aplicación completa.
- Comparaciones imposibles en `ModulePage.tsx` contra recursos `sesiones` y `misiones` que ya no administra, con el código y el estado asociados eliminados.
- La calificación del anfitrión: el servicio enviaba `karma` y el backend exige `valor` con `-1` o `1`, por lo que toda calificación fallaba con `400`. La interfaz ahora ofrece buena o mala experiencia y muestra el resultado en pantalla.
- El aviso por posición ocupada al mover un objeto, que antes se guardaba en un estado que no se dibujaba.
- Los dos avisos de lint de las pantallas nuevas, reemplazando la recarga por un contador de revisión.
- La columna Descripción en el listado de misiones, que antes no permitía distinguir una misión de otra.

Los recorridos de navegador se actualizaron a la interfaz vigente de sesiones y misiones. Verificación local tras la reparación: backend compila con 76 pruebas unitarias y 19 de integración; frontend compila, sin avisos de lint y con 51 pruebas; 4 recorridos E2E aprobados.

## Comunicación HTTP

Los servicios de usuarios, jugadores y partidas ya utilizan `api.ts`. Una búsqueda de `fetch(` en `frontend/src` encuentra únicamente el cliente común.

Una respuesta protegida `401` notifica al contexto, que limpia identidad, usuarios y perfiles. El layout protegido existente redirige al login al perder la identidad. Un rechazo de contraseña al iniciar sesión no dispara esa notificación. Las recargas de listas iniciadas antes de limpiar la sesión no vuelven a introducir datos privados.

El cliente también identifica errores de conexión sin reintentar escrituras, admite respuestas `204` y conserva el estado HTTP ante cuerpos de error inesperados. La prueba de contexto verifica la limpieza de identidad y listas ante un `401` del cliente real, y el primer recorrido de navegador comprueba que ese `401` termina en el login al intentar volver a una ruta privada.

## Carga de pantallas y perfiles combinados

Las cargas iniciales de clases, tiendas y personajes usan su estado inicial de carga; los reintentos se solicitan desde eventos y descartan respuestas de efectos anteriores o pantallas desmontadas. Se eliminaron las tres advertencias de React sin desactivar reglas de lint.

Personajes comprueba la existencia del perfil jugador independientemente del perfil anfitrión. Antes, una cuenta con ambos perfiles no veía la opción de crear personajes.

Verificación local: compilación correcta, 52 pruebas aprobadas y lint sin errores ni advertencias. Las nuevas pruebas cubren reintentos después de fallos de conexión en las tres páginas y creación de personajes con perfiles combinados.

## Rutas inexistentes

`App.tsx` ya no envía cualquier dirección desconocida al dashboard. La ruta comodín muestra `NotFoundPage`, que informa la dirección solicitada y ofrece volver al dashboard si hay sesión o ir al login si no la hay. Está cubierta por una prueba de componente y por un recorrido de navegador.

## Pruebas de navegador

Cuatro recorridos locales aprobados con Chromium, Express y MySQL reales, sin reemplazar las respuestas de la API:

- Registro de anfitrión, login, creación de partida y sesión planificada, persistencia después de recargar, invalidación de cookie y redirección al login ante un `401`.
- Cierre de sesión desde el botón y bloqueo del acceso posterior a una ruta privada.
- Dos cuentas separadas: el anfitrión crea clase y partida; el jugador crea su personaje; el anfitrión inicia una sesión con ese participante, completa una misión con 50 XP y 100 monedas, finaliza la sesión y recibe karma +1 del jugador. Se verifica que no se ofrece completar de nuevo la misión y que el personaje conserva 50 XP y 200 monedas tras recargar.
- Dentro del tercer recorrido se crea una tienda y un objeto de valor 40, se compra (saldo 160), se crea un segundo inventario y se mueve el objeto a su posición 2. Luego se vende por 28 (70 %), se comprueba que sale del inventario y que el saldo persistido queda en 188.
- Una dirección inexistente con sesión iniciada muestra la página de error, conserva la ruta en la barra y permite volver al dashboard.

El recorrido positivo de juego y comercio queda comprobado. Esto no demuestra todos los permisos ni todas las variantes de negocio: deben contrastarse también con las pruebas unitarias, de integración y la matriz de requisitos pendiente. Tampoco sustituye la revisión responsive y de accesibilidad.

Para repetirlos desde la raíz:

```powershell
npm ci
npm --prefix frontend ci
npx playwright install chromium
# Definir TEST_DB_URL en el entorno local (cadena de PostgreSQL), sin subirla al repositorio.
npm run test:e2e
```

La suite exige `TEST_DB_URL` explícito, crea un esquema `rpg_e2e_<identificador aleatorio>` dentro de esa base y elimina únicamente ese esquema al finalizar, incluso ante fallos de pruebas. Nunca toca el esquema `public`. Un corte forzado del proceso puede impedir la limpieza: revisar cualquier esquema residual antes de eliminarlo manualmente.

Los puertos 5174 y 3101 deben estar libres. El preparador E2E levanta Vite dentro del mismo proceso, con la raíz `frontend/`, y redirige `/api` al backend de prueba en `127.0.0.1:3101`; por eso no depende del `webServer` de Playwright ni de `API_PROXY_TARGET`. Al ejecutar la aplicación a mano, Vite conserva su destino habitual `localhost:3000` o el que indique `API_PROXY_TARGET`. Las capturas y trazas de fallos quedan en `test-results/`, excluido de Git.

## Evidencia de verificación local (15/9/2026)

Ejecutado sobre `ramaEmaIteracion2y3`, con dependencias instaladas mediante `npm ci` en la raíz y en
`frontend/`:

| Comando | Resultado |
| --- | --- |
| `npm run build` (backend) | Compila sin errores |
| `npm test` (backend) | 11 archivos, **83 pruebas aprobadas** (76 previas + 7 nuevas de cuentas y sesión) |
| `npm run build` (frontend) | Compila sin errores |
| `npm run lint` (frontend) | Sin errores ni advertencias |
| `npm test` (frontend) | 17 archivos, **61 pruebas aprobadas** (51 previas + 10 nuevas de perfiles y registro) |

Pruebas nuevas incorporadas en esta tanda:

- `src/tests/auth.cuentas.test.ts` — registro sin devolver la contraseña y con hash scrypt, nickname
  repetido detectado antes y durante el guardado, contraseña corta, login/`/me`/logout con cookie y
  mismo mensaje para credenciales incorrectas. Monta el router real de autenticación sobre un
  `EntityManager` simulado, así que no necesita MySQL.
- `frontend/src/pages/__tests__/RegisterPage.test.tsx` — alta de jugador y de anfitrión, contraseñas
  que no coinciden, longitud mínima y rechazo del servidor por nickname repetido.
- `frontend/src/pages/__tests__/ProfilesPage.test.tsx` — datos propios, alta y baja de cada perfil,
  karma calculado por el servidor, edición sin enviar el identificador y cierre de sesión al cambiar
  la contraseña.

**Lo que no se pudo ejecutar en esta máquina:** `npm run test:integration` y `npm run test:e2e`
necesitan un MySQL local, que acá no está instalado. La última corrida verde de ambos es la de
Actions citada más abajo. Antes de la entrega hay que volver a ejecutarlos, porque el recorrido E2E
de registro se actualizó para completar el campo «Repetir contraseña» que ahora pide la pantalla.

## Semana del 17 al 23 de septiembre (Renzo Scollo)

Trabajo transversal de calidad. Todo lo de esta sección se ejecutó contra MySQL real y quedó en la
rama `renzo/semana-17-23`.

| Tarea | Resultado |
| --- | --- |
| Recorrido responsive en 375, 768 y 1280 px | `e2e/responsive.spec.ts`: 12 pantallas privadas × 3 anchos + login y registro en 375, con 38 capturas |
| Revisión de accesibilidad | `e2e/accesibilidad.spec.ts`: axe-core con WCAG 2.0 A/AA en 13 pantallas, sin violaciones graves |
| Recorridos negativos | `e2e/rechazos.spec.ts`: misión sin participantes o ya completada, segunda sesión en curso, misión repetida, autocalificación y doble calificación |
| Plantilla de PR | `.github/pull_request_template.md` con la lista de verificación que incluye el run de Actions en verde |
| Cobertura de pruebas | `npm run test:coverage` en backend y frontend, con umbrales publicados como artefacto en Actions |
| Verificador de enlaces | `npm run docs:check` recorre los `.md` y falla si un enlace relativo quedó roto |
| Mensajes de error | Se eliminaron dos `catch` que solo escribían en consola (`PartidaFormulario`, `PersonajeFormulario`) |

Los cuatro defectos de presentación corregidos y sus causas están en
[evidencia_calidad_visual.md](evidencia_calidad_visual.md): la grilla del dashboard, las tablas
anchas de tiendas, sesiones y misiones, el ancho de los formularios de juego y varios contrastes que
no llegaban a 4.5:1. En accesibilidad se corrigió un `select` sin nombre y una tarjeta de clase con
controles anidados.

Los umbrales de cobertura arrancan en el valor real medido el 21/9/2026 (backend: 30 % de líneas,
35 % de funciones; frontend: 47 % de líneas, 36 % de funciones). Son un freno contra regresiones, no
un objetivo de calidad: las pruebas de integración cubren buena parte del backend y todavía no
reportan cobertura. Subirlos es trabajo pendiente del grupo.

## Migración a PostgreSQL (Supabase)

Rama `ImplementacionSupabase`, 7 de octubre de 2026. La base pasó de MySQL local a **PostgreSQL en
Supabase**, un servicio independiente con persistencia en disco, accedido por MikroORM, con concurrencia
de usuarios y sin necesidad de ejecutarse en local. La evidencia de cada suite está en
[evidencia_tests.md](evidencia_tests.md).

### Qué cambió

- **Driver y conexión:** `@mikro-orm/postgresql` y `pg` en lugar de `@mikro-orm/mysql` y `mysql2`; una sola
  variable, `SUPABASE_DB_URL`, con el Session pooler de Supabase (TLS). `.env.example` actualizado.
- **Bloqueos de concurrencia:** PostgreSQL no admite `FOR UPDATE` sobre el lado opcional de un `LEFT JOIN`;
  las consultas con bloqueo que cargan `Objeto.tienda` e `Objeto.inventario` ahora usan `select-in`
  ([detalle](evidencia_concurrencia.md)).
- **Errores de clave duplicada:** código `23505` en lugar de `ER_DUP_ENTRY`.
- **Pruebas:** integración y E2E usan un esquema temporal dentro de `TEST_DB_URL` en lugar de crear una
  base. El CI usa un servicio `postgres:17`.
- **Seguridad de la base:** Supabase expone `public` por una API REST con una clave pública, así que las
  12 tablas tienen Row Level Security activada y sin políticas (`npm run db:rls`). El backend se conecta
  como dueño de las tablas y no se ve afectado.
- **Rendimiento:** `requireAuth` pide usuario y roles en paralelo: un viaje a la base por request en lugar
  de tres. Los listados bajaron de ~750 ms a ~370 ms medidos desde otro continente.
- **Seguridad del servidor:** la defensa CSRF por `Origin` acepta el origen propio del servidor, necesario
  porque ahora el backend sirve también el frontend compilado (`src/tests/origen.test.ts`).

### Verificado

| Qué | Resultado |
| --- | --- |
| Unitarias del backend / frontend | 114 / 71 aprobadas |
| Integración contra PostgreSQL | 22 de 22 aprobadas, 72,36 % de líneas |
| Recorridos de navegador | 9 de 9 con `E2E_TIMEOUT_MS=240000`; 6 de 9 con el límite por defecto (60 s) |
| Tablas creadas en Supabase (`public`) | 12 tablas, 14 claves foráneas, RLS activa en las 12 |
| Caso de uso completo contra la base real de Supabase, por la API | Login de ambos roles, partida, personaje (dinero 100, xp 0, nivel 1 fijados por el servidor), sesión, misión con reparto, finalización, karma, compra (saldo 120), recompra rechazada (409), venta (saldo 145), permisos (403) y sesión inválida tras logout (401) |
| Aplicación completa desde un solo servidor | `npm start` sirve la API y el frontend compilado en `http://localhost:3000`, con *fallback* a `index.html` |

### Pendiente y límites

- **GitHub Actions con PostgreSQL:** el workflow nuevo todavía no se ejecutó; no hay run verde con la
  base nueva.
- **Copia de seguridad:** [respaldo.md](respaldo.md) pasó a `pg_dump`/`psql` y no se verificó, porque
  esas herramientas no estaban instaladas.
- **Despliegue en un proveedor:** Completado y verificado. La aplicación está publicada y activa en Render ([https://gestor-de-turnos-para-partidas-de-juegos.onrender.com](https://gestor-de-turnos-para-partidas-de-juegos.onrender.com)), sirviendo el backend Express y el frontend Vite en un solo servicio conectado a PostgreSQL en Supabase.
- **Latencia:** los tiempos medidos son desde otro continente hacia la región de la base. Con el backend
  publicado en una región cercana deberían bajar mucho, pero no está medido.
- **Datos de prueba:** la base de Supabase contiene, además del catálogo de demostración, restos de la
  verificación manual de esta migración (una partida, un personaje, dinero y karma modificados). Conviene
  limpiarlos antes de grabar la demostración.
- **Documentos de verificación:** `verificacion_usuarios_auth.md` conserva menciones a MySQL porque
  registra la corrida de verificación de ese módulo realizada en septiembre.
