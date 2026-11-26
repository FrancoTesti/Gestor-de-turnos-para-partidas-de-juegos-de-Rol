import jwt from 'jsonwebtoken';
import { createHash } from 'node:crypto';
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
  pwh?: string;
}

const JWT_SECRET = process.env.JWT_SECRET || 'rpg-jwt-secret-gestor-turnos-catedra-2026';
const JWT_EXPIRES_IN = '8h';
const cookieName = 'rpg_session';
const nicknameEnUso = 'Ese nickname ya está en uso. Elegí otro para poder iniciar sesión.';
const sessionDuration = 8 * 60 * 60 * 1000;
const digest = (s: string) => createHash('sha256').update(s).digest('hex');

export function emitirToken(idUsuario: number, nickname: string, contrasena?: string): string {
  const pwh = contrasena ? digest(contrasena) : undefined;
  return jwt.sign(
    { sub: String(idUsuario), idUsuario, nickname, ...(pwh ? { pwh } : {}) },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function verificarToken(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as TokenPayload;
}

export const publicUser = (u: Usuario) => ({
  idUsuario: u.idUsuario,
  nombreUsuario: u.nombreUsuario,
  nickname: u.nickname,
  imagen: u.imagen,
});

export function createAuth(em: EntityManager) {
  const revokedTokens = new Set<string>();
  const attempts = new Map<string, { count: number; expires: number }>();
  const cookie = {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/api',
  };

  const tokenFrom = (req: Request): string | undefined => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice('Bearer '.length).trim();
    }
    return req.headers.cookie
      ?.split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);
  };

  const identity = async (idUsuario: number): Promise<Identity> => {
    const [anfitrion, jugador] = await Promise.all([
      em.findOne(Anfitrion, { usuario: { idUsuario } }),
      em.findOne(Jugador, { usuario: { idUsuario } }),
    ]);
    return { idUsuario, anfitrion: !!anfitrion, jugador: !!jugador };
  };

  const requireAuth: RequestHandler = async (req, res, next) => {
    const token = tokenFrom(req);
    if (!token || revokedTokens.has(token)) {
      res.status(401).json({ message: 'Iniciá sesión para continuar' });
      return;
    }

    let payload: TokenPayload;
    try {
      payload = verificarToken(token);
    } catch {
      res.status(401).json({ message: 'La sesión expiró' });
      return;
    }

    const [user, roles] = await Promise.all([
      em.findOne(Usuario, { idUsuario: payload.idUsuario }),
      identity(payload.idUsuario),
    ]);

    if (!user || (payload.pwh && digest(user.contrasena) !== payload.pwh)) {
      revokedTokens.add(token);
      res.status(401).json({ message: 'La sesión expiró' });
      return;
    }

    req.identity = roles;
    next();
  };

  const router = Router();

  router.use((req, res, next) => {
    if (req.method !== 'POST' || req.path === '/logout') {
      next();
      return;
    }
    const now = Date.now();
    for (const [key, value] of attempts) {
      if (value.expires <= now) attempts.delete(key);
    }
    const key = req.ip ?? 'unknown';
    const value = attempts.get(key) ?? { count: 0, expires: now + 15 * 60 * 1000 };
    value.count++;
    attempts.set(key, value);
    if (value.count > 30) {
      res.status(429).json({ message: 'Demasiados intentos. Probá en 15 minutos.' });
      return;
    }
    next();
  });

  router.post('/register', async (req, res) => {
    const data = crearUsuarioSchema
      .extend({ tipo: z.enum(['jugador', 'anfitrion']) })
      .parse(req.body);

    if (await em.findOne(Usuario, { nickname: data.nickname })) {
      res.status(409).json({ message: nicknameEnUso });
      return;
    }

    try {
      const result = await em.transactional(async (tx) => {
        const u = tx.create(Usuario, {
          nombreUsuario: data.nombreUsuario,
          nickname: data.nickname,
          imagen: data.imagen ?? '',
          contrasena: await hashPassword(data.contrasena),
        });
        if (data.tipo === 'jugador') {
          tx.create(Jugador, { usuario: u, estado: true });
        } else {
          tx.create(Anfitrion, { usuario: u, cantPartidasActuales: 0, karma: 0 });
        }
        await tx.flush();
        return publicUser(u);
      });
      res.status(201).json(result);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        res.status(409).json({ message: nicknameEnUso });
        return;
      }
      throw error;
    }
  });

  router.post('/login', async (req, res) => {
    const data = z
      .object({
        nickname: z.string().trim().min(1).max(50),
        contrasena: z.string().min(1).max(100),
      })
      .strict()
      .parse(req.body);

    const u = await em.findOne(Usuario, { nickname: data.nickname });
    const valid = await verifyPassword(
      data.contrasena,
      u?.contrasena ?? `s$${'0'.repeat(32)}$${'0'.repeat(64)}`
    );

    if (!u || !valid) {
      res.status(401).json({ message: 'Usuario o contraseña incorrecta' });
      return;
    }

    const token = emitirToken(u.idUsuario, u.nickname, u.contrasena);
    const roles = await identity(u.idUsuario);

    res.setHeader('Authorization', `Bearer ${token}`);
    res
      .cookie(cookieName, token, { ...cookie, maxAge: sessionDuration })
      .json({
        token,
        usuario: publicUser(u),
        roles,
      });
  });

  router.get('/me', requireAuth, async (req, res) => {
    const u = await em.findOneOrFail(Usuario, { idUsuario: req.identity!.idUsuario });
    res.json({ usuario: publicUser(u), roles: req.identity });
  });

  router.post('/logout', (req, res) => {
    const token = tokenFrom(req);
    if (token) revokedTokens.add(token);
    res.clearCookie(cookieName, cookie).sendStatus(204);
  });

  return { router, requireAuth };
}
