// Pruebas del circuito de cuentas (registro, login, sesión y logout) sin MySQL:
// se monta el router real de autenticación sobre un EntityManager simulado.
import { afterEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { EntityManager, UniqueConstraintViolationException } from '@mikro-orm/core';
import { createAuth } from '../routes/auth.routes';
import { emitirToken, versionContrasena } from '../security/auth';
import { manejarErrores } from '../app';
import { Usuario } from '../entities/User.entity';
import { Jugador } from '../entities/Player.entity';
import { hashPassword } from '../security/password';

// El secreto se fija antes de que se evalúen los imports para poder firmar tokens de prueba.
const SECRETO = vi.hoisted(() => (process.env.JWT_SECRET = 'secreto-de-las-pruebas-de-cuentas'));

type Fila = Record<string, unknown>;

function emSimulado(opciones: { fallaFlush?: boolean } = {}) {
  const usuarios: Fila[] = [];
  const jugadores: Fila[] = [];
  const anfitriones: Fila[] = [];
  const tablas = new Map<unknown, Fila[]>([
    [Usuario, usuarios],
    [Jugador, jugadores],
  ]);
  let proximoId = 1;
  const buscar = (entidad: unknown, condicion: Fila) => {
    const filas = tablas.get(entidad) ?? anfitriones;
    return (
      filas.find((fila) =>
        Object.entries(condicion).every(([campo, valor]) => {
          if (campo === 'usuario')
            return (fila.usuario as Fila)?.idUsuario === (valor as Fila).idUsuario;
          return fila[campo] === valor;
        }),
      ) ?? null
    );
  };
  const pendientes: Array<[unknown, Fila]> = [];
  const tx = {
    create: (entidad: unknown, datos: Fila) => {
      const fila = { ...datos, ...(entidad === Usuario ? { idUsuario: proximoId++ } : {}) };
      pendientes.push([entidad, fila]);
      return fila;
    },
    flush: async () => {
      if (opciones.fallaFlush)
        throw new UniqueConstraintViolationException(new Error('Duplicate entry'));
      for (const [entidad, fila] of pendientes.splice(0))
        (tablas.get(entidad) ?? anfitriones).push(fila);
    },
  };
  const em = {
    findOne: async (entidad: unknown, condicion: Fila) => buscar(entidad, condicion),
    findOneOrFail: async (entidad: unknown, condicion: Fila) => buscar(entidad, condicion),
    transactional: async (accion: (tx: unknown) => Promise<unknown>) => accion(tx),
    // AuthService.findAccount: cuenta + roles con una sola consulta (LEFT JOIN a los dos perfiles).
    getConnection: () => ({
      execute: async (_sql: string, [idUsuario]: number[]) => {
        const esDelUsuario = (fila: Fila) => (fila.usuario as Fila)?.idUsuario === idUsuario;
        return usuarios
          .filter((fila) => fila.idUsuario === idUsuario)
          .map((fila) => ({
            contrasena: fila.contrasena,
            anfitrion: anfitriones.some(esDelUsuario),
            jugador: jugadores.some(esDelUsuario),
          }));
      },
    }),
  } as unknown as EntityManager;
  return { em, usuarios };
}

let servidor: Server | undefined;

function levantar(em: EntityManager) {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', createAuth(em).router);
  app.use(manejarErrores);
  servidor = app.listen(0);
  const { port } = servidor.address() as AddressInfo;
  return `http://127.0.0.1:${port}/api/auth`;
}

const pedir = (base: string, ruta: string, cuerpo?: unknown, cookie?: string) =>
  fetch(`${base}${ruta}`, {
    method: cuerpo === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
  });

const cuerpoDe = async (respuesta: Response) =>
  (await respuesta.json()) as { message?: string; usuario?: { nickname: string } };

const cuenta = {
  nombreUsuario: 'Emanuel Salomón',
  nickname: 'emasalomon',
  contrasena: 'PruebaSegura123',
  tipo: 'jugador',
};

afterEach(() => {
  servidor?.close();
  servidor = undefined;
});

describe('cuentas y sesión', () => {
  it('registra una cuenta sin devolver la contraseña y guarda el hash', async () => {
    const { em, usuarios } = emSimulado();
    const base = levantar(em);

    const respuesta = await pedir(base, '/register', cuenta);

    expect(respuesta.status).toBe(201);
    const cuerpo = await respuesta.json();
    expect(cuerpo).toEqual({
      idUsuario: 1,
      nombreUsuario: 'Emanuel Salomón',
      nickname: 'emasalomon',
      imagen: '',
    });
    expect(cuerpo).not.toHaveProperty('contrasena');
    expect(usuarios[0].contrasena).not.toBe('PruebaSegura123');
    expect(String(usuarios[0].contrasena)).toMatch(/^s\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
  });

  it('explica que el nickname está repetido en vez de dar un error genérico', async () => {
    const { em } = emSimulado();
    const base = levantar(em);
    await pedir(base, '/register', cuenta);

    const repetido = await pedir(base, '/register', { ...cuenta, nombreUsuario: 'Otra persona' });

    expect(repetido.status).toBe(409);
    expect((await cuerpoDe(repetido)).message).toMatch(/nickname ya está en uso/);
  });

  it('también avisa si la restricción única salta durante el guardado', async () => {
    const { em } = emSimulado({ fallaFlush: true });
    const base = levantar(em);

    const respuesta = await pedir(base, '/register', cuenta);

    expect(respuesta.status).toBe(409);
    expect((await cuerpoDe(respuesta)).message).toMatch(/nickname ya está en uso/);
  });

  it('rechaza contraseñas cortas con el detalle del campo', async () => {
    const { em } = emSimulado();
    const base = levantar(em);

    const respuesta = await pedir(base, '/register', { ...cuenta, contrasena: '123' });

    expect(respuesta.status).toBe(400);
    expect((await cuerpoDe(respuesta)).message).toContain('contrasena');
  });

  it('inicia sesión, recupera la sesión con la cookie y la cierra', async () => {
    const { em, usuarios } = emSimulado();
    usuarios.push({
      idUsuario: 7,
      nombreUsuario: 'Emanuel',
      nickname: 'ema',
      imagen: '',
      contrasena: await hashPassword('PruebaSegura123'),
    });
    const base = levantar(em);

    const login = await pedir(base, '/login', { nickname: 'ema', contrasena: 'PruebaSegura123' });
    expect(login.status).toBe(200);
    // El token no viaja en el cuerpo ni en un encabezado legible por JavaScript: solo en la cookie httpOnly.
    expect(login.headers.get('authorization')).toBeNull();
    expect(await login.json()).toEqual({
      usuario: { idUsuario: 7, nombreUsuario: 'Emanuel', nickname: 'ema', imagen: '' },
      roles: { idUsuario: 7, anfitrion: false, jugador: false },
    });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    expect(cookie).toMatch(/^rpg_session=/);
    expect(login.headers.get('set-cookie')).toContain('HttpOnly');

    // Recupera la sesión con la cookie
    const yo = await pedir(base, '/me', undefined, cookie);
    expect(yo.status).toBe(200);
    expect((await cuerpoDe(yo)).usuario!.nickname).toBe('ema');

    // Los clientes que no son navegador pueden mandar el mismo token como Authorization: Bearer <token>
    const yoBearer = await fetch(`${base}/me`, {
      headers: { Authorization: `Bearer ${cookie.slice('rpg_session='.length)}` },
    });
    expect(yoBearer.status).toBe(200);
    expect((await yoBearer.json()).usuario.nickname).toBe('ema');

    expect((await pedir(base, '/logout', {}, cookie)).status).toBe(204);
    expect((await pedir(base, '/me', undefined, cookie)).status).toBe(401);
  });

  it('da el mismo mensaje para nickname inexistente y contraseña incorrecta', async () => {
    const { em, usuarios } = emSimulado();
    usuarios.push({
      idUsuario: 7,
      nombreUsuario: 'Emanuel',
      nickname: 'ema',
      imagen: '',
      contrasena: await hashPassword('PruebaSegura123'),
    });
    const base = levantar(em);

    const malaClave = await pedir(base, '/login', { nickname: 'ema', contrasena: 'otraClave' });
    const inexistente = await pedir(base, '/login', {
      nickname: 'nadie',
      contrasena: 'PruebaSegura123',
    });

    expect(malaClave.status).toBe(401);
    expect(inexistente.status).toBe(401);
    expect((await cuerpoDe(malaClave)).message).toBe('Usuario o contraseña incorrecta');
    expect((await cuerpoDe(inexistente)).message).toBe('Usuario o contraseña incorrecta');
  });

  it('sin cookie válida no hay sesión que recuperar', async () => {
    const { em } = emSimulado();
    const base = levantar(em);

    expect((await pedir(base, '/me')).status).toBe(401);
    expect((await pedir(base, '/me', undefined, 'rpg_session=inventado')).status).toBe(401);
  });

  it('invalida la sesión cuando cambia la contraseña del usuario', async () => {
    const { em, usuarios } = emSimulado();
    usuarios.push({
      idUsuario: 7,
      nombreUsuario: 'Emanuel',
      nickname: 'ema',
      imagen: '',
      contrasena: await hashPassword('PruebaSegura123'),
    });
    const base = levantar(em);

    const login = await pedir(base, '/login', { nickname: 'ema', contrasena: 'PruebaSegura123' });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')!.split(';')[0];

    const yoAntes = await pedir(base, '/me', undefined, cookie);
    expect(yoAntes.status).toBe(200);

    usuarios[0].contrasena = await hashPassword('NuevaClave456');

    const yoDespues = await pedir(base, '/me', undefined, cookie);
    expect(yoDespues.status).toBe(401);
    expect((await cuerpoDe(yoDespues)).message).toBe('La sesión expiró');
  });

  describe('tokens falsificados o vencidos', () => {
    const conBearer = (base: string, token: string) =>
      fetch(`${base}/me`, { headers: { Authorization: `Bearer ${token}` } });

    const conUsuario = async () => {
      const { em, usuarios } = emSimulado();
      const contrasena = await hashPassword('PruebaSegura123');
      usuarios.push({
        idUsuario: 7,
        nombreUsuario: 'Emanuel',
        nickname: 'ema',
        imagen: '',
        contrasena,
      });
      const datos = { sub: '7', idUsuario: 7, nickname: 'ema', pwv: versionContrasena(contrasena) };
      return { base: levantar(em), contrasena, datos };
    };

    it('acepta un token bien firmado (control de los casos siguientes)', async () => {
      const { base, datos } = await conUsuario();

      expect((await conBearer(base, jwt.sign(datos, SECRETO, { expiresIn: '1h' }))).status).toBe(
        200,
      );
    });

    it('rechaza un token sin la versión de la contraseña', async () => {
      const { base, datos } = await conUsuario();
      const { pwv: _omitida, ...sinVersion } = datos;

      expect(
        (await conBearer(base, jwt.sign(sinVersion, SECRETO, { expiresIn: '1h' }))).status,
      ).toBe(401);
    });

    it('rechaza un token firmado con otro secreto', async () => {
      const { base, datos } = await conUsuario();

      expect(
        (await conBearer(base, jwt.sign(datos, 'otro-secreto', { expiresIn: '1h' }))).status,
      ).toBe(401);
      // El secreto que estaba publicado en el repositorio ya no sirve para firmar.
      expect(
        (
          await conBearer(
            base,
            jwt.sign(datos, 'rpg-jwt-secret-gestor-turnos-catedra-2026', { expiresIn: '1h' }),
          )
        ).status,
      ).toBe(401);
    });

    it('rechaza un token vencido', async () => {
      const { base, datos } = await conUsuario();

      const respuesta = await conBearer(base, jwt.sign(datos, SECRETO, { expiresIn: '-1s' }));

      expect(respuesta.status).toBe(401);
      expect((await cuerpoDe(respuesta)).message).toBe('La sesión expiró');
    });

    it('rechaza un token sin vencimiento', async () => {
      const { base, datos } = await conUsuario();

      expect((await conBearer(base, jwt.sign(datos, SECRETO))).status).toBe(401);
    });

    it('cerrar sesión con un token inventado no rompe ni afecta otras sesiones', async () => {
      const { base, contrasena } = await conUsuario();
      const tokenValido = emitirToken(7, 'ema', contrasena);

      expect((await pedir(base, '/logout', {}, 'rpg_session=basura.que.no-es-un-jwt')).status).toBe(
        204,
      );
      expect((await pedir(base, '/logout', {})).status).toBe(204);
      expect((await conBearer(base, tokenValido)).status).toBe(200);
    });
  });

  it('sin JWT_SECRET fuera de las pruebas la aplicación no arranca', () => {
    const { em } = emSimulado();
    vi.stubEnv('JWT_SECRET', '');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VITEST', '');
    try {
      expect(() => createAuth(em)).toThrow(/JWT_SECRET/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
