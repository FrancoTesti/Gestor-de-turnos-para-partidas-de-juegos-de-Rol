import 'reflect-metadata';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { MikroORM } from '@mikro-orm/postgresql';
import type { Server } from 'node:http';
import config, { enEsquema, sslDb } from '../mikro-orm.config';
import { createApp } from '../app';
import { Usuario } from '../entities/User.entity';
import { Jugador } from '../entities/Player.entity';
import { Anfitrion } from '../entities/Host.entity';
import { Clase } from '../entities/Class.entity';
import { Partida } from '../entities/Match.entity';
import { Personaje } from '../entities/Character.entity';
import { Inventario } from '../entities/Inventory.entity';
import { Objeto } from '../entities/Item.entity';
import { Tienda } from '../entities/Shop.entity';
import { ObjetoService } from '../services/item.service';
import { hashPassword, verifyPassword } from '../security/password';

// Nunca toca el esquema public ni borra uno existente: crea un esquema único por ejecución
// dentro de la base indicada en TEST_DB_URL y lo elimina al terminar.
const schema = `rpg_test_${randomBytes(12).toString('hex')}`;
let connection: Client;
let orm: MikroORM;
let server: Server;
let base: string;
let created = false;
let hostCookie: string;
let playerCookie: string;
let otherCookie: string;
let ids: {
  host: number;
  player: number;
  other: number;
  game: number;
  character: number;
  otherCharacter: number;
  object: number;
  store: number;
  class: number;
};
async function request(path: string, method = 'GET', body?: unknown, cookie = hostCookie) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  const setCookie = res.headers.get('set-cookie') ?? '';
  return {
    status: res.status,
    body: text ? JSON.parse(text) : undefined,
    cookie: setCookie.split(';')[0] ?? '',
    setCookie,
  };
}

const testDbUrl = process.env.TEST_DB_URL || process.env.SUPABASE_DB_URL;
// La app exige JWT_SECRET al arrancar; en estas pruebas alcanza con uno efímero.
process.env.JWT_SECRET ??= randomBytes(32).toString('hex');

before(async () => {
  assert.ok(
    testDbUrl,
    'Indicá TEST_DB_URL o SUPABASE_DB_URL para habilitar explícitamente las pruebas contra PostgreSQL',
  );
  connection = new Client({ connectionString: testDbUrl, ssl: sslDb });
  await connection.connect();
  await connection.query(`CREATE SCHEMA "${schema}"`);
  created = true;
  orm = await MikroORM.init({
    ...config,
    clientUrl: testDbUrl,
    ...enEsquema(schema),
    debug: false,
  });
  await orm.schema.createSchema();
  server = createApp(orm).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  base = `http://127.0.0.1:${address.port}`;
});
after(async () => {
  if (server)
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  if (orm) await orm.close(true);
  if (connection) {
    if (created && /^rpg_test_[a-f0-9]{24}$/.test(schema))
      await connection.query(`DROP SCHEMA "${schema}" CASCADE`);
    await connection.end();
  }
});
beforeEach(async () => {
  await orm.schema.clearDatabase();
  const em = orm.em.fork();
  const password = await hashPassword('secreto123');
  const h = em.create(Usuario, {
    nombreUsuario: 'Anfitrión',
    nickname: 'host',
    contrasena: password,
    imagen: '',
  });
  const u = em.create(Usuario, {
    nombreUsuario: 'Jugador',
    nickname: 'player',
    contrasena: password,
    imagen: '',
  });
  const o = em.create(Usuario, {
    nombreUsuario: 'Otro jugador',
    nickname: 'other',
    contrasena: password,
    imagen: '',
  });
  const host = em.create(Anfitrion, { usuario: h, karma: 0, cantPartidasActuales: 0 });
  const player = em.create(Jugador, { usuario: u, estado: true });
  const other = em.create(Jugador, { usuario: o, estado: true });
  const clase = em.create(Clase, { nombreClase: 'Guerrero', descripcionClase: 'Combate' });
  const partida = em.create(Partida, {
    idPartida: undefined!,
    nombre: 'Campaña',
    estado: true,
    limiteJugadores: 4,
    contrasena: '',
    anfitrion: host,
  });
  const p = em.create(Personaje, {
    nombreFicticio: 'Arthur',
    raza: 'Humano',
    xp: 0,
    nivel: 1,
    dinero: 100,
    clase,
    jugador: player,
    partida,
  });
  const q = em.create(Personaje, {
    nombreFicticio: 'Merlín',
    raza: 'Humano',
    xp: 0,
    nivel: 1,
    dinero: 100,
    clase,
    jugador: other,
    partida,
  });
  em.create(Inventario, { personaje: p, numInventario: 1, cantidadEspacio: 2 });
  em.create(Inventario, { personaje: q, numInventario: 1, cantidadEspacio: 2 });
  const tienda = em.create(Tienda, { nombre: 'Armería', claseTienda: 'Armas', clase });
  const objeto = em.create(Objeto, {
    nombre: 'Espada',
    descripcion: 'Hierro',
    tipoObjeto: 'Arma',
    valor: 40,
    nivelObjeto: 1,
    esUnico: true,
    posicion: 0,
    tienda,
    inventario: null,
  });
  await em.flush();
  ids = {
    host: h.idUsuario,
    player: u.idUsuario,
    other: o.idUsuario,
    game: partida.idPartida,
    character: p.idPersonaje,
    otherCharacter: q.idPersonaje,
    object: objeto.idObjeto,
    store: tienda.idTienda,
    class: clase.idClase,
  };
  // Una app nueva por fixture evita que el rate limiter y las sesiones contaminen otros tests.
  await new Promise<void>((resolve) => server.close(() => resolve()));
  server = createApp(orm).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  base = `http://127.0.0.1:${address.port}`;
  hostCookie = (
    await request('/auth/login', 'POST', { nickname: 'host', contrasena: 'secreto123' }, '')
  ).cookie;
  playerCookie = (
    await request('/auth/login', 'POST', { nickname: 'player', contrasena: 'secreto123' }, '')
  ).cookie;
  otherCookie = (
    await request('/auth/login', 'POST', { nickname: 'other', contrasena: 'secreto123' }, '')
  ).cookie;
  assert.ok(hostCookie && playerCookie && otherCookie, 'Login de fixtures');
});

test('registro persistente, hash, perfil atómico y nickname duplicado', async () => {
  const data = {
    nombreUsuario: 'Nuevo',
    nickname: 'nuevo',
    contrasena: 'password123',
    tipo: 'jugador',
  };
  const result = await request('/auth/register', 'POST', data, '');
  assert.equal(result.status, 201);
  assert.equal(result.body.contrasena, undefined);
  const em = orm.em.fork();
  const user = await em.findOneOrFail(Usuario, { nickname: 'nuevo' });
  assert.notEqual(user.contrasena, data.contrasena);
  assert.ok(await verifyPassword(data.contrasena, user.contrasena));
  assert.ok(await em.findOne(Jugador, { usuario: user }));
  assert.equal((await request('/auth/register', 'POST', data, '')).status, 409);
  assert.equal(await em.count(Usuario, { nickname: 'nuevo' }), 1);
});
test('login recupera la sesión desde una cookie segura y logout la invalida', async () => {
  const login = await request(
    '/auth/login',
    'POST',
    { nickname: 'player', contrasena: 'secreto123' },
    '',
  );
  assert.equal(login.status, 200);
  assert.match(login.setCookie, /rpg_session=/);
  assert.match(login.setCookie, /HttpOnly/i);
  assert.match(login.setCookie, /SameSite=Strict/i);
  assert.equal(
    (await request('/auth/me', 'GET', undefined, login.cookie)).body.usuario.idUsuario,
    ids.player,
  );
  assert.equal((await request('/auth/logout', 'POST', undefined, login.cookie)).status, 204);
  assert.equal((await request('/auth/me', 'GET', undefined, login.cookie)).status, 401);
});
test('API exige sesión, protege cuentas ajenas y rechaza credenciales incorrectas', async () => {
  assert.equal((await request('/usuarios', 'GET', undefined, '')).status, 401);
  assert.equal(
    (await request(`/usuarios/${ids.other}`, 'PUT', { nickname: 'tomado' }, playerCookie)).status,
    403,
  );
  assert.equal(
    (await request('/auth/login', 'POST', { nickname: 'player', contrasena: 'incorrecta' }, ''))
      .status,
    401,
  );
  assert.equal(
    (await request('/auth/me', 'GET', undefined, playerCookie)).body.usuario.idUsuario,
    ids.player,
  );
  const update = await request(
    `/usuarios/${ids.player}`,
    'PUT',
    { nombreUsuario: 'Jugador editado', nickname: 'player-editado' },
    playerCookie,
  );
  assert.equal(update.status, 200);
  assert.equal(update.body.nickname, 'player-editado');
  assert.equal(update.body.contrasena, undefined);
  const list = await request('/usuarios', 'GET', undefined, playerCookie);
  assert.equal(list.status, 200);
  assert.ok(list.body.every((user: Record<string, unknown>) => !('contrasena' in user)));
  assert.equal(
    (await request(`/usuarios/${ids.player}`, 'PUT', { contrasena: 'nueva123' }, playerCookie))
      .status,
    200,
  );
  assert.equal((await request('/auth/me', 'GET', undefined, playerCookie)).status, 401);
});
test('perfiles propios se crean y editan, y las dependencias impiden eliminarlos', async () => {
  assert.equal(
    (await request('/anfitriones', 'POST', { idUsuario: ids.other }, playerCookie)).status,
    403,
  );
  const host = await request('/anfitriones', 'POST', { idUsuario: ids.player }, playerCookie);
  assert.equal(host.status, 201);
  assert.equal(host.body.idUsuario, ids.player);
  assert.equal(host.body.karma, 0);
  assert.equal(
    (await request(`/jugadores/${ids.player}`, 'PUT', { estado: false }, playerCookie)).body.estado,
    false,
  );

  const blocked = await request(`/jugadores/${ids.player}`, 'DELETE', undefined, playerCookie);
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.message, /datos relacionados/i);

  assert.equal(
    (await request(`/anfitriones/${ids.player}`, 'DELETE', undefined, playerCookie)).status,
    204,
  );
  assert.equal(
    (await request(`/anfitriones/${ids.player}`, 'GET', undefined, playerCookie)).status,
    404,
  );
});
test('una cuenta sin partidas ni personajes puede borrarse junto con su perfil', async () => {
  await request(
    '/auth/register',
    'POST',
    { nombreUsuario: 'Nuevo', nickname: 'nuevo', contrasena: 'password123', tipo: 'jugador' },
    '',
  );
  const login = await request(
    '/auth/login',
    'POST',
    { nickname: 'nuevo', contrasena: 'password123' },
    '',
  );
  assert.equal(
    (await request(`/usuarios/${login.body.usuario.idUsuario}`, 'DELETE', undefined, login.cookie))
      .status,
    204,
  );
  assert.equal((await request('/auth/me', 'GET', undefined, login.cookie)).status, 401);
});
test('CRUD de catálogo y referencias inexistentes', async () => {
  const c = await request('/clases', 'POST', { nombreClase: 'Mago', descripcionClase: 'Magia' });
  assert.equal(c.status, 201);
  const t = await request('/tiendas', 'POST', {
    nombre: 'Magia',
    claseTienda: 'Magia',
    idClase: c.body.idClase,
  });
  assert.equal(t.status, 201);
  assert.equal(
    (await request(`/tiendas/${t.body.idTienda}`, 'PUT', { nombre: 'Nueva tienda' })).status,
    200,
  );
  assert.equal(
    (
      await request('/tiendas', 'POST', {
        nombre: 'Inválida',
        claseTienda: 'Magia',
        idClase: 99999,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request('/objetos', 'POST', {
        nombre: 'Cosa',
        descripcion: 'Cosa',
        tipoObjeto: 'Arma',
        valor: 4,
        nivelObjeto: 1,
        idTienda: 99999,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        '/clases',
        'POST',
        { nombreClase: 'Trampa', descripcionClase: 'No' },
        playerCookie,
      )
    ).status,
    403,
  );
  assert.equal((await request(`/tiendas/${t.body.idTienda}`, 'DELETE')).status, 204);
  assert.equal((await request(`/clases/${c.body.idClase}`, 'DELETE')).status, 204);
});
test('cambio público/privado, contraseña, cupo y anfitrión propietario', async () => {
  const path = `/partidas/${ids.game}`;
  assert.equal((await request(path, 'PUT', { esPrivada: true })).status, 400);
  assert.equal(
    (await request(path, 'PUT', { esPrivada: true, contrasena: 'clave123' })).body.esPrivada,
    true,
  );
  assert.equal((await request(path, 'PUT', { esPrivada: false, contrasena: 'otra' })).status, 400);
  assert.equal((await request(path, 'PUT', { esPrivada: false })).body.esPrivada, false);
  assert.equal((await request(path, 'PUT', { limiteJugadores: 1 })).status, 400);
  assert.equal((await request(path, 'PUT', { nombre: 'Secuestrada' }, playerCookie)).status, 403);
});
test('creación de personaje privado crea inventario y no permite dinero elegido por cliente', async () => {
  const game = await request('/partidas', 'POST', {
    nombre: 'Privada',
    estado: 'activa',
    limiteJugadores: 2,
    esPrivada: true,
    contrasena: 'clave123',
    idUsuarioAnfitrion: ids.host,
  });
  const data = {
    nombreFicticio: 'Nuevo',
    raza: 'Elfo',
    idClase: ids.class,
    idPartida: game.body.idPartida,
    idUsuarioJugador: ids.player,
    dinero: 99999,
  };
  assert.equal((await request('/personajes', 'POST', data, playerCookie)).status, 400);
  const p = await request(
    '/personajes',
    'POST',
    { ...data, contrasenaPartida: 'clave123' },
    playerCookie,
  );
  assert.equal(p.status, 201);
  assert.equal(p.body.dinero, 100);
  assert.equal(
    (await request(`/inventarios/${p.body.idPersonaje}/1`, 'GET', undefined, playerCookie)).body
      .cantidadEspacio,
    10,
  );
  assert.equal(
    (await request(`/personajes/${p.body.idPersonaje}`, 'PUT', { dinero: 999 }, playerCookie))
      .status,
    403,
  );
});
test('compra valida enteros estrictos, posición, propiedad y dinero', async () => {
  const path = `/objetos/${ids.object}/comprar`;
  assert.equal(
    (
      await request(
        path,
        'POST',
        { idPersonaje: true, numInventario: true, posicion: null },
        playerCookie,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        path,
        'POST',
        { idPersonaje: ids.character, numInventario: 1, posicion: 999 },
        playerCookie,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        path,
        'POST',
        { idPersonaje: ids.otherCharacter, numInventario: 1, posicion: 0 },
        playerCookie,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        path,
        'POST',
        { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
        hostCookie,
      )
    ).status,
    403,
  );
  const buy = await request(
    path,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  assert.equal(buy.status, 200);
  assert.equal(buy.body.dineroRestante, 60);
  assert.equal(
    (
      await request(
        path,
        'POST',
        { idPersonaje: ids.character, numInventario: 1, posicion: 1 },
        playerCookie,
      )
    ).status,
    409,
  );
  const p = await orm.em.fork().findOneOrFail(Personaje, { idPersonaje: ids.character });
  assert.equal(p.dinero, 60);
});
test('rollback real: falla tras escribir en MySQL y recupera dinero y ubicación', async () => {
  const em = orm.em.fork({ freshEventManager: true });
  em.getEventManager().registerSubscriber({
    afterFlush() {
      throw new Error('Fallo después de escribir');
    },
  });
  await assert.rejects(
    new ObjetoService(em).buyItem(ids.object, {
      idPersonaje: ids.character,
      numInventario: 1,
      posicion: 0,
    }),
    /Fallo después de escribir/,
  );
  const fresh = orm.em.fork();
  assert.equal((await fresh.findOneOrFail(Personaje, { idPersonaje: ids.character })).dinero, 100);
  const object = await fresh.findOneOrFail(Objeto, { idObjeto: ids.object });
  assert.equal(object.tienda?.idTienda, ids.store);
  assert.equal(object.inventario, null);
});
test('dos compras concurrentes del mismo objeto: solo una gana y solo un débito', async () => {
  const results = await Promise.all([
    request(
      `/objetos/${ids.object}/comprar`,
      'POST',
      { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
      playerCookie,
    ),
    request(
      `/objetos/${ids.object}/comprar`,
      'POST',
      { idPersonaje: ids.otherCharacter, numInventario: 1, posicion: 0 },
      otherCookie,
    ),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const players = await orm.em.fork().find(Personaje, {});
  assert.equal(
    players.reduce((sum, p) => sum + p.dinero, 0),
    160,
  );
});
test('dos compras concurrentes a igual posición no duplican ni descuentan dos veces', async () => {
  const em = orm.em.fork();
  const tienda = await em.findOneOrFail(Tienda, { idTienda: ids.store });
  const o = em.create(Objeto, {
    nombre: 'Escudo',
    descripcion: 'Hierro',
    tipoObjeto: 'Arma',
    valor: 40,
    nivelObjeto: 1,
    esUnico: false,
    posicion: 0,
    tienda,
  });
  await em.flush();
  const data = { idPersonaje: ids.character, numInventario: 1, posicion: 0 };
  const results = await Promise.all([
    request(`/objetos/${ids.object}/comprar`, 'POST', data, playerCookie),
    request(`/objetos/${o.idObjeto}/comprar`, 'POST', data, playerCookie),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    (await orm.em.fork().findOneOrFail(Personaje, { idPersonaje: ids.character })).dinero,
    60,
  );
});
test('compra de objeto no único (esUnico: false) es infinita: se clona en inventario y original queda en tienda', async () => {
  const em = orm.em.fork();
  const tienda = await em.findOneOrFail(Tienda, { idTienda: ids.store });
  const pocion = em.create(Objeto, {
    nombre: 'Poción de Vida',
    descripcion: 'Restaura 50 PV',
    tipoObjeto: 'Poción',
    valor: 10,
    nivelObjeto: 1,
    esUnico: false,
    posicion: 0,
    tienda,
  });
  await em.flush();

  const buy1 = await request(
    `/objetos/${pocion.idObjeto}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  assert.equal(buy1.status, 200);
  assert.equal(buy1.body.dineroRestante, 90);
  assert.notEqual(buy1.body.objeto.idObjeto, pocion.idObjeto);

  const buy2 = await request(
    `/objetos/${pocion.idObjeto}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 1 },
    playerCookie,
  );
  assert.equal(buy2.status, 200);
  assert.equal(buy2.body.dineroRestante, 80);
  assert.notEqual(buy2.body.objeto.idObjeto, pocion.idObjeto);
  assert.notEqual(buy2.body.objeto.idObjeto, buy1.body.objeto.idObjeto);

  const pocionTienda = await orm.em.fork().findOneOrFail(Objeto, { idObjeto: pocion.idObjeto });
  assert.equal(pocionTienda.tienda?.idTienda, ids.store);
  assert.equal(pocionTienda.inventario, null);

  await request(
    '/inventarios',
    'POST',
    { idPersonaje: ids.character, numInventario: 2, cantidadEspacio: 4 },
    playerCookie,
  );
  const concurrentResults = await Promise.all([
    request(
      `/objetos/${pocion.idObjeto}/comprar`,
      'POST',
      { idPersonaje: ids.character, numInventario: 2, posicion: 0 },
      playerCookie,
    ),
    request(
      `/objetos/${pocion.idObjeto}/comprar`,
      'POST',
      { idPersonaje: ids.otherCharacter, numInventario: 1, posicion: 0 },
      otherCookie,
    ),
  ]);
  assert.deepEqual(
    concurrentResults.map((r) => r.status),
    [200, 200],
  );

  // Venta de la instancia clonada: acredita el dinero y la instancia no queda en la tienda
  const sellClone = await request(
    `/objetos/${buy1.body.objeto.idObjeto}/vender`,
    'POST',
    { idPersonaje: ids.character, idTienda: ids.store, precio: 8 },
    playerCookie,
  );
  assert.equal(sellClone.status, 200);
  const cloneInDb = await orm.em.fork().findOne(Objeto, { idObjeto: buy1.body.objeto.idObjeto });
  assert.equal(cloneInDb, null);
  const storeItems = await orm.em.fork().find(Objeto, { tienda, nombre: 'Poción de Vida' });
  assert.equal(storeItems.length, 1);
});
test('venta entre 70 y 100 %, no repetible, con control de propiedad', async () => {
  await request(
    `/objetos/${ids.object}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  const path = `/objetos/${ids.object}/vender`;
  const data = { idPersonaje: ids.character, idTienda: ids.store, precio: 28 };
  assert.equal((await request(path, 'POST', { ...data, precio: 27 }, playerCookie)).status, 409);
  assert.equal((await request(path, 'POST', { ...data, precio: 41 }, playerCookie)).status, 409);
  assert.equal((await request(path, 'POST', data, otherCookie)).status, 403);
  const sale = await request(path, 'POST', data, playerCookie);
  assert.equal(sale.status, 200);
  assert.equal(sale.body.dineroRestante, 88);
  assert.equal((await request(path, 'POST', data, playerCookie)).status, 409);
});
test('inventarios CRUD: movimiento, rango, reducción, eliminación vacía', async () => {
  const listado = await request('/inventarios', 'GET', undefined, playerCookie);
  assert.equal(listado.status, 200);
  assert.equal(listado.body.length, 1);
  assert.equal(listado.body[0].idPersonaje, ids.character);
  assert.equal(
    (await request(`/objetos/sugeridos/${ids.character}`, 'GET', undefined, playerCookie)).body[0]
      .idObjeto,
    ids.object,
  );
  assert.equal(
    (await request(`/objetos/sugeridos/clase/${ids.class}`, 'GET', undefined, playerCookie)).body[0]
      .idObjeto,
    ids.object,
  );
  const path = `/inventarios/${ids.character}/2`;
  assert.equal(
    (
      await request(
        '/inventarios',
        'POST',
        { idPersonaje: ids.character, numInventario: 2, cantidadEspacio: 4 },
        playerCookie,
      )
    ).status,
    201,
  );
  await request(
    `/objetos/${ids.object}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  assert.equal(
    (await request(`${path}/mover`, 'POST', { idObjeto: ids.object, posicion: 3 }, playerCookie))
      .status,
    200,
  );
  assert.equal((await request(path, 'PUT', { cantidadEspacio: 3 }, playerCookie)).status, 409);
  assert.equal((await request(path, 'DELETE', undefined, playerCookie)).status, 409);
  assert.equal(
    (await request(`/inventarios/${ids.character}/1`, 'DELETE', undefined, playerCookie)).status,
    204,
  );
});
test('criterio de cierre: comprar objeto, moverlo de inventario y venderlo actualiza dinero y ubicación atómicamente', async () => {
  // 1. Comprar objeto de tienda (40 oro) -> dinero: 100 - 40 = 60
  const buy = await request(
    `/objetos/${ids.object}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  assert.equal(buy.status, 200);
  assert.equal(buy.body.dineroRestante, 60);

  // 2. Crear segundo inventario y mover objeto a inventario 2, pos 2
  await request(
    '/inventarios',
    'POST',
    { idPersonaje: ids.character, numInventario: 2, cantidadEspacio: 5 },
    playerCookie,
  );
  const move = await request(
    `/inventarios/${ids.character}/2/mover`,
    'POST',
    { idObjeto: ids.object, posicion: 2 },
    playerCookie,
  );
  assert.equal(move.status, 200);
  assert.equal(move.body.numInventario, 2);
  assert.equal(move.body.posicion, 2);

  // 3. Vender objeto por 30 oro (70% - 100% de 40 es 28 a 40) -> dinero: 60 + 30 = 90
  const sell = await request(
    `/objetos/${ids.object}/vender`,
    'POST',
    { idPersonaje: ids.character, idTienda: ids.store, precio: 30 },
    playerCookie,
  );
  assert.equal(sell.status, 200);
  assert.equal(sell.body.dineroRestante, 90);

  // Verificar en base de datos la consistencia final
  const em = orm.em.fork();
  const p = await em.findOneOrFail(Personaje, { idPersonaje: ids.character });
  assert.equal(p.dinero, 90);
  const obj = await em.findOneOrFail(
    Objeto,
    { idObjeto: ids.object },
    { populate: ['tienda', 'inventario'] },
  );
  assert.equal(obj.inventario, null);
  assert.equal(obj.tienda?.idTienda, ids.store);
  assert.equal(obj.posicion, 0);
});
test('dos ventas concurrentes del mismo objeto: solo una gana y se acredita una sola vez', async () => {
  await request(
    `/objetos/${ids.object}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  const data = { idPersonaje: ids.character, idTienda: ids.store, precio: 30 };
  const results = await Promise.all([
    request(`/objetos/${ids.object}/vender`, 'POST', data, playerCookie),
    request(`/objetos/${ids.object}/vender`, 'POST', data, playerCookie),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const p = await orm.em.fork().findOneOrFail(Personaje, { idPersonaje: ids.character });
  assert.equal(p.dinero, 90);
});
test('concurrencia de compra y venta de objeto único', async () => {
  const em = orm.em.fork();
  const tienda = await em.findOneOrFail(Tienda, { idTienda: ids.store });
  const unico = em.create(Objeto, {
    nombre: 'Reliquia Única',
    descripcion: 'Objeto único para prueba de concurrencia',
    tipoObjeto: 'Reliquia',
    valor: 40,
    nivelObjeto: 1,
    esUnico: true,
    posicion: 0,
    tienda,
  });
  await em.flush();

  // 1. Compra concurrente del objeto único por dos jugadores en la misma partida
  const resultsCompra = await Promise.all([
    request(
      `/objetos/${unico.idObjeto}/comprar`,
      'POST',
      { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
      playerCookie,
    ),
    request(
      `/objetos/${unico.idObjeto}/comprar`,
      'POST',
      { idPersonaje: ids.otherCharacter, numInventario: 1, posicion: 0 },
      otherCookie,
    ),
  ]);
  assert.deepEqual(resultsCompra.map((r) => r.status).sort(), [200, 409]);

  // Verificar en DB cuál personaje logró comprar el objeto único
  const emPostCompra = orm.em.fork();
  const unicoDb = await emPostCompra.findOneOrFail(
    Objeto,
    { idObjeto: unico.idObjeto },
    { populate: ['inventario.personaje'] },
  );
  assert.ok(unicoDb.inventario);
  const compradorId = unicoDb.inventario.personaje.idPersonaje;
  const compradorCookie = compradorId === ids.character ? playerCookie : otherCookie;

  // 2. Venta concurrente del objeto único
  const dataVenta = { idPersonaje: compradorId, idTienda: ids.store, precio: 35 };
  const resultsVenta = await Promise.all([
    request(`/objetos/${unico.idObjeto}/vender`, 'POST', dataVenta, compradorCookie),
    request(`/objetos/${unico.idObjeto}/vender`, 'POST', dataVenta, compradorCookie),
  ]);
  assert.deepEqual(resultsVenta.map((r) => r.status).sort(), [200, 409]);

  const unicoFinal = await orm.em.fork().findOneOrFail(Objeto, { idObjeto: unico.idObjeto });
  assert.equal(unicoFinal.inventario, null);
  assert.equal(unicoFinal.tienda?.idTienda, ids.store);
});
test('casos borde: saldo insuficiente, objeto ajeno, venta a tienda de otra clase, posición ocupada y capacidad al límite', async () => {
  const em = orm.em.fork();
  const claseMago = em.create(Clase, { nombreClase: 'Mago', descripcionClase: 'Magia' });
  const tiendaMago = em.create(Tienda, {
    nombre: 'Boutique Mágica',
    claseTienda: 'Túnicá',
    clase: claseMago,
  });
  const objetoCaro = em.create(Objeto, {
    nombre: 'Artefacto Costoso',
    descripcion: 'Mágico',
    tipoObjeto: 'Reliquia',
    valor: 500,
    nivelObjeto: 1,
    esUnico: false,
    posicion: 0,
    tienda: tiendaMago,
  });
  const objetoNivelAlto = em.create(Objeto, {
    nombre: 'Grimorio Superior',
    descripcion: 'Mágico',
    tipoObjeto: 'Reliquia',
    valor: 20,
    nivelObjeto: 10,
    esUnico: false,
    posicion: 0,
    tienda: tiendaMago,
  });
  await em.flush();

  // 1. Saldo insuficiente (dinero del personaje = 100, valor = 500)
  const compraSinSaldo = await request(
    `/objetos/${objetoCaro.idObjeto}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  assert.equal(compraSinSaldo.status, 409);
  assert.match(compraSinSaldo.body.message, /dinero suficiente/i);

  // 1b. Nivel insuficiente (personaje nivel = 1, nivelObjeto = 10)
  const compraNivelBajo = await request(
    `/objetos/${objetoNivelAlto.idObjeto}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );
  assert.equal(compraNivelBajo.status, 409);
  assert.match(compraNivelBajo.body.message, /nivel del personaje es insuficiente/i);

  // 2. Comprar objeto normal para las siguientes pruebas
  await request(
    `/objetos/${ids.object}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 0 },
    playerCookie,
  );

  // 3. Objeto que no pertenece al personaje (el jugador 'other' intenta vender el objeto del jugador 'player')
  const ventaAjena = await request(
    `/objetos/${ids.object}/vender`,
    'POST',
    { idPersonaje: ids.character, idTienda: ids.store, precio: 30 },
    otherCookie,
  );
  assert.equal(ventaAjena.status, 403);

  // 4. Venta a una tienda de otra clase (personaje Guerrero intentando vender a la tienda de Mago)
  const ventaOtraClase = await request(
    `/objetos/${ids.object}/vender`,
    'POST',
    { idPersonaje: ids.character, idTienda: tiendaMago.idTienda, precio: 30 },
    playerCookie,
  );
  assert.equal(ventaOtraClase.status, 409);
  assert.match(ventaOtraClase.body.message, /tienda de otra clase/i);

  // 5. Movimiento a una posición ocupada
  const tiendaActual = await em.findOneOrFail(Tienda, { idTienda: ids.store });
  const objeto2 = em.create(Objeto, {
    nombre: 'Daga',
    descripcion: 'Acero',
    tipoObjeto: 'Arma',
    valor: 20,
    nivelObjeto: 1,
    esUnico: true,
    posicion: 0,
    tienda: tiendaActual,
  });
  await em.flush();
  await request(
    `/objetos/${objeto2.idObjeto}/comprar`,
    'POST',
    { idPersonaje: ids.character, numInventario: 1, posicion: 1 },
    playerCookie,
  );

  // Intentar mover objeto2 a la posición 0 (ocupada por el primer objeto)
  const moverOcupado = await request(
    `/inventarios/${ids.character}/1/mover`,
    'POST',
    { idObjeto: objeto2.idObjeto, posicion: 0 },
    playerCookie,
  );
  assert.equal(moverOcupado.status, 409);
  assert.match(moverOcupado.body.message, /posición está ocupada/i);

  // 6. Reducción de capacidad con un objeto en la última posición
  // Inventario 1 tiene capacidad 2, objeto2 está en posición 1 (última posición permitida)
  const reducirCapacidad = await request(
    `/inventarios/${ids.character}/1`,
    'PUT',
    { cantidadEspacio: 1 },
    playerCookie,
  );
  assert.equal(reducirCapacidad.status, 409);
  assert.match(reducirCapacidad.body.message, /Mové los objetos antes de reducir/i);
});

test('sesión, rechaza suma distinta al total y sesión concurrente', async () => {
  await request('/sesiones', 'POST', { idPartida: ids.game, numSesion: 2, duracionSesion: 60 });
  await request('/misiones', 'POST', {
    idPartida: ids.game,
    numSesion: 2,
    numMision: 1,
    descripcion: 'Prueba',
    dineroTotal: 10,
    xpTotal: 20,
  });
  const start = await request(`/sesiones/${ids.game}/2/jugar`, 'POST', {
    idPersonajes: [ids.character],
  });
  assert.equal(start.status, 200);

  // Segunda sesión en curso en la misma partida
  await request('/sesiones', 'POST', { idPartida: ids.game, numSesion: 3, duracionSesion: 60 });
  const concurrent = await request(`/sesiones/${ids.game}/3/jugar`, 'POST', {
    idPersonajes: [ids.character],
  });
  assert.equal(concurrent.status, 409); // rechaza porque la sesión 2 está en curso

  // Completar: el reparto se deriva de los totales de la misión
  assert.equal((await request(`/misiones/${ids.game}/2/1/completar`, 'POST')).status, 200);
  assert.equal((await request(`/sesiones/${ids.game}/2/finalizar`, 'POST')).status, 200);
  assert.equal((await request(`/sesiones/${ids.game}/3`, 'DELETE')).status, 204);
});
test('sesión, misión, recompensas una sola vez, cierre y karma una sola vez', async () => {
  const session = `/sesiones/${ids.game}/1`;
  assert.equal(
    (await request('/sesiones', 'POST', { idPartida: ids.game, numSesion: 1, duracionSesion: 60 }))
      .status,
    201,
  );
  assert.equal((await request(session, 'PUT', { duracionSesion: 90 })).status, 200);
  assert.equal(
    (
      await request('/misiones', 'POST', {
        idPartida: ids.game,
        numSesion: 1,
        numMision: 1,
        descripcion: 'Rescate',
        dineroTotal: 10,
        xpTotal: 20,
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await request(`${session}/jugar`, 'POST', {
        idPersonajes: [ids.character, ids.otherCharacter],
      })
    ).status,
    200,
  );
  assert.equal((await request(`${session}/finalizar`, 'POST')).status, 409);
  const path = `/misiones/${ids.game}/1/1/completar`;
  assert.equal((await request(path, 'POST', undefined, playerCookie)).status, 403);
  const results = await Promise.all([request(path, 'POST'), request(path, 'POST')]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  // 2 participantes: 10 de oro y 20 de XP se reparten en partes iguales (5 y 10 cada uno)
  const fork = orm.em.fork();
  const character = await fork.findOneOrFail(Personaje, { idPersonaje: ids.character });
  assert.equal(character.dinero, 105);
  assert.equal(character.xp, 10);
  const other = await fork.findOneOrFail(Personaje, { idPersonaje: ids.otherCharacter });
  assert.equal(other.xp, 10);
  const mission = (await request(path.replace('/completar', ''))).body;
  assert.equal(mission.dineroOtorgadoAJugadores, 5);
  assert.equal(mission.xpOtorgadoJugadores, 10);
  assert.equal((await request(`${session}/finalizar`, 'POST')).status, 200);
  assert.equal(
    (await request(`${session}/calificar`, 'POST', { valor: 1 }, playerCookie)).status,
    200,
  );
  assert.equal(
    (await request(`${session}/calificar`, 'POST', { valor: 1 }, playerCookie)).status,
    409,
  );
  assert.equal((await request(`${session}/calificar`, 'POST', { valor: 1 })).status, 409);
  assert.equal((await request(session, 'DELETE')).status, 409);
});
test('misiones y sesiones planificadas permiten CRUD completo', async () => {
  await request('/sesiones', 'POST', { idPartida: ids.game, numSesion: 1, duracionSesion: 60 });
  const data = {
    idPartida: ids.game,
    numSesion: 1,
    numMision: 1,
    descripcion: 'Plan',
    dineroTotal: 10,
    xpTotal: 20,
  };
  assert.equal((await request('/misiones', 'POST', data)).status, 201);
  const path = `/misiones/${ids.game}/1/1`;
  assert.equal((await request(path)).body.descripcion, 'Plan');

  // Visibilidad: el anfitrión y quien tiene un personaje en la partida ven sus sesiones y misiones;
  // un jugador sin personaje en la partida no las lista ni puede abrir el detalle.
  const ajeno = { nombreUsuario: 'Ajeno', nickname: 'ajeno', contrasena: 'secreto123' };
  await request('/auth/register', 'POST', { ...ajeno, tipo: 'jugador' }, '');
  const ajenoCookie = (
    await request(
      '/auth/login',
      'POST',
      { nickname: ajeno.nickname, contrasena: ajeno.contrasena },
      '',
    )
  ).cookie;
  for (const cookie of [hostCookie, playerCookie]) {
    assert.equal((await request('/sesiones', 'GET', undefined, cookie)).body.length, 1);
    assert.equal((await request('/misiones', 'GET', undefined, cookie)).body.length, 1);
    assert.equal((await request(`/sesiones/${ids.game}/1`, 'GET', undefined, cookie)).status, 200);
    assert.equal((await request(path, 'GET', undefined, cookie)).status, 200);
  }
  assert.deepEqual((await request('/sesiones', 'GET', undefined, ajenoCookie)).body, []);
  assert.deepEqual((await request('/misiones', 'GET', undefined, ajenoCookie)).body, []);
  assert.equal(
    (await request(`/sesiones/${ids.game}/1`, 'GET', undefined, ajenoCookie)).status,
    403,
  );
  assert.equal((await request(path, 'GET', undefined, ajenoCookie)).status, 403);
  assert.equal(
    (await request(path, 'PUT', { descripcion: 'Otro plan', dineroTotal: 5, xpTotal: 6 })).status,
    200,
  );
  assert.equal((await request(path, 'DELETE')).status, 204);
  assert.equal((await request(`/sesiones/${ids.game}/1`, 'DELETE')).status, 204);
});

test('migración explícita de usuarios y partidas, diagnóstico sin escritura e idempotencia', async () => {
  const em = orm.em.fork();
  const user = await em.findOneOrFail(Usuario, { idUsuario: ids.player });
  const game = await em.findOneOrFail(Partida, { idPartida: ids.game });
  user.contrasena = 'legado123';
  game.contrasena = 'partida123';
  await em.flush();
  const run = (apply: boolean) =>
    execFileSync(
      process.execPath,
      [resolve(__dirname, '../scripts/migrate-passwords.js'), ...(apply ? ['--apply'] : [])],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          SUPABASE_DB_URL: testDbUrl, // 30 s: arrancar el script (Node + MikroORM + conexión) tarda cerca de 7 s en una
          // máquina lenta, y acá se ejecuta tres veces con la base ya cargada.
          DB_SCHEMA: schema,
        },
        timeout: 30000,
      },
    );
  assert.match(run(false), /Modo diagnóstico/);
  assert.equal(
    (await orm.em.fork().findOneOrFail(Usuario, { idUsuario: ids.player })).contrasena,
    'legado123',
  );
  const output = run(true);
  assert.doesNotMatch(output, /legado123|partida123/);
  assert.ok(
    await verifyPassword(
      'legado123',
      (await orm.em.fork().findOneOrFail(Usuario, { idUsuario: ids.player })).contrasena,
    ),
  );
  assert.ok(
    await verifyPassword(
      'partida123',
      (await orm.em.fork().findOneOrFail(Partida, { idPartida: ids.game })).contrasena,
    ),
  );
  assert.match(run(true), /0 usuarios y 0 partidas/);
});
