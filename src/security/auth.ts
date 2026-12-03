import jwt from 'jsonwebtoken';
import { createHmac } from 'node:crypto';
import { Router, type Request, type RequestHandler } from 'express';
import { EntityManager, UniqueConstraintViolationException } from '@mikro-orm/core';
import { z } from 'zod';
import { Usuario } from '../entities/User.entity';
import { Jugador } from '../entities/Player.entity';
import { Anfitrion } from '../entities/Host.entity';
import { crearUsuarioSchema } from '../schemas/user.schema';
import { hashPassword, verifyPassword } from './password';

export interface Identity {
  idUsuario: number;
  anfitrion: boolean;
  jugador: boolean;
}

declare global {
  namespace Express {
    interface Request {
      identity?: Identity;
    }
  }
}

export interface TokenPayload {
  sub: string;
  idUsuario: number;
  nickname: string;
  /** Versión opaca de la contraseña: cambia cuando el usuario la cambia e invalida el token. */
  pwv: string;
  exp: number;
}

const JWT_EXPIRES_IN = '8h';
const cookieName = 'rpg_session';
const nicknameEnUso = 'Ese nickname ya está en uso. Elegí otro para poder iniciar sesión.';
const sessionDuration = 8 * 60 * 60 * 1000;
const loginWindow = 15 * 60 * 1000;
const maxAttemptsPerWindow = 30;
const sesionExpirada = 'La sesión expiró';

// ---------------------------------------------------------------------------
// Secreto y tokens
// ---------------------------------------------------------------------------

/**
 * Secreto de firma. Es obligatorio: sin JWT_SECRET cualquiera que lea el repositorio podría
 * firmar tokens. Solo las pruebas automáticas (NODE_ENV=test o Vitest) usan uno fijo.
 */
function jwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return 'secreto-solo-para-pruebas';
  throw new Error(
    'Falta la variable de entorno JWT_SECRET. Generá una con ' +
      "`node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"` y agregala al .env.",
  );
}

/** Huella corta y opaca del hash guardado: no revela nada del hash y cambia junto con la contraseña. */
export function versionContrasena(contrasenaHasheada: string): string {
  return createHmac('sha256', jwtSecret()).update(contrasenaHasheada).digest('hex').slice(0, 16);
}

export function emitirToken(
  idUsuario: number,
  nickname: string,
  contrasenaHasheada: string,
): string {
  return jwt.sign(
    { sub: String(idUsuario), idUsuario, nickname, pwv: versionContrasena(contrasenaHasheada) },
    jwtSecret(),
    { algorithm: 'HS256', expiresIn: JWT_EXPIRES_IN },
  );
}

/** Verifica firma, vencimiento y forma del payload. Lanza si el token no sirve. */
export function verificarToken(token: string): TokenPayload {
  const payload = jwt.verify(token, jwtSecret(), { algorithms: ['HS256'] });
  if (
    typeof payload === 'string' ||
    typeof payload.idUsuario !== 'number' ||
    typeof payload.pwv !== 'string' ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('Token con payload inválido');
  }
  return payload as unknown as TokenPayload;
}

function tokenFromRequest(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return req.headers.cookie
    ?.split(';')
    .map((cookiePair) => cookiePair.trim())
    .find((cookiePair) => cookiePair.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
}

/** Tokens revocados (logout o contraseña cambiada) hasta su vencimiento; después ya no hacen falta. */
function createRevocationList() {
  const expirationByToken = new Map<string, number>();
  return {
    has: (token: string) => expirationByToken.has(token),
    add(token: string, expSeconds: number) {
      const nowSeconds = Date.now() / 1000;
      for (const [revokedToken, expiration] of expirationByToken) {
        if (expiration <= nowSeconds) expirationByToken.delete(revokedToken);
      }
      expirationByToken.set(token, expSeconds);
    },
  };
}

// ---------------------------------------------------------------------------
// Límite de intentos
// ---------------------------------------------------------------------------

/** Hasta 30 POST (registro o login) por IP cada 15 minutos. El logout no cuenta. */
function createRateLimiter(): RequestHandler {
  const attempts = new Map<string, { count: number; expires: number }>();
  return (req, res, next) => {
    if (req.method !== 'POST' || req.path === '/logout') {
      next();
      return;
    }
    const now = Date.now();
    for (const [ip, attempt] of attempts) {
      if (attempt.expires <= now) attempts.delete(ip);
    }
    const ip = req.ip ?? 'unknown';
    const attempt = attempts.get(ip) ?? { count: 0, expires: now + loginWindow };
    attempt.count++;
    attempts.set(ip, attempt);
    if (attempt.count > maxAttemptsPerWindow) {
      res.status(429).json({ message: 'Demasiados intentos. Probá en 15 minutos.' });
      return;
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export const publicUser = (usuario: Usuario) => ({
  idUsuario: usuario.idUsuario,
  nombreUsuario: usuario.nombreUsuario,
  nickname: usuario.nickname,
  imagen: usuario.imagen,
});

const registerSchema = crearUsuarioSchema.extend({ tipo: z.enum(['jugador', 'anfitrion']) });
const loginSchema = z
  .object({
    nickname: z.string().trim().min(1).max(50),
    contrasena: z.string().min(1).max(100),
  })
  .strict();

export function createAuth(em: EntityManager) {
  jwtSecret(); // falla al arrancar, no en el primer login, si falta JWT_SECRET

  const revokedTokens = createRevocationList();
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/api',
  };

  const findIdentity = async (idUsuario: number): Promise<Identity> => {
    const [anfitrion, jugador] = await Promise.all([
      em.findOne(Anfitrion, { usuario: { idUsuario } }),
      em.findOne(Jugador, { usuario: { idUsuario } }),
    ]);
    return { idUsuario, anfitrion: !!anfitrion, jugador: !!jugador };
  };

  const requireAuth: RequestHandler = async (req, res, next) => {
    const token = tokenFromRequest(req);
    if (!token || revokedTokens.has(token)) {
      res.status(401).json({ message: 'Iniciá sesión para continuar' });
      return;
    }

    let payload: TokenPayload;
    try {
      payload = verificarToken(token);
    } catch {
      res.status(401).json({ message: sesionExpirada });
      return;
    }

    const [usuario, roles] = await Promise.all([
      em.findOne(Usuario, { idUsuario: payload.idUsuario }),
      findIdentity(payload.idUsuario),
    ]);

    if (!usuario || versionContrasena(usuario.contrasena) !== payload.pwv) {
      revokedTokens.add(token, payload.exp);
      res.status(401).json({ message: sesionExpirada });
      return;
    }

    req.identity = roles;
    next();
  };

  const register: RequestHandler = async (req, res) => {
    const data = registerSchema.parse(req.body);

    if (await em.findOne(Usuario, { nickname: data.nickname })) {
      res.status(409).json({ message: nicknameEnUso });
      return;
    }

    try {
      const result = await em.transactional(async (tx) => {
        const usuario = tx.create(Usuario, {
          nombreUsuario: data.nombreUsuario,
          nickname: data.nickname,
          imagen: data.imagen ?? '',
          contrasena: await hashPassword(data.contrasena),
        });
        if (data.tipo === 'jugador') {
          tx.create(Jugador, { usuario, estado: true });
        } else {
          tx.create(Anfitrion, { usuario, cantPartidasActuales: 0, karma: 0 });
        }
        await tx.flush();
        return publicUser(usuario);
      });
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        res.status(409).json({ message: nicknameEnUso });
        return;
      }
      throw error;
    }
  };

  const login: RequestHandler = async (req, res) => {
    const data = loginSchema.parse(req.body);

    const usuario = await em.findOne(Usuario, { nickname: data.nickname });
    // Si el usuario no existe se verifica igual contra un hash ficticio: mismo tiempo de respuesta.
    const valid = await verifyPassword(
      data.contrasena,
      usuario?.contrasena ?? `s$${'0'.repeat(32)}$${'0'.repeat(64)}`,
    );

    if (!usuario || !valid) {
      res.status(401).json({ message: 'Usuario o contraseña incorrecta' });
      return;
    }

    // El token viaja solo en la cookie httpOnly: el JavaScript del navegador nunca lo ve.
    const token = emitirToken(usuario.idUsuario, usuario.nickname, usuario.contrasena);
    res
      .cookie(cookieName, token, { ...cookieOptions, maxAge: sessionDuration })
      .json({ usuario: publicUser(usuario), roles: await findIdentity(usuario.idUsuario) });
  };

  const me: RequestHandler = async (req, res) => {
    const usuario = await em.findOneOrFail(Usuario, { idUsuario: req.identity!.idUsuario });
    res.json({ usuario: publicUser(usuario), roles: req.identity });
  };

  const logout: RequestHandler = (req, res) => {
    const token = tokenFromRequest(req);
    if (token) {
      try {
        revokedTokens.add(token, verificarToken(token).exp);
      } catch {
        // Token inválido o vencido: ya no sirve para nada, no hay nada que revocar.
      }
    }
    res.clearCookie(cookieName, cookieOptions).sendStatus(204);
  };

  const router = Router();
  router.use(createRateLimiter());
  router.post('/register', register);
  router.post('/login', login);
  router.get('/me', requireAuth, me);
  router.post('/logout', logout);

  return { router, requireAuth };
}
