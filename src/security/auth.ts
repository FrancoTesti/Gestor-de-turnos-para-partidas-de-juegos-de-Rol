import jwt from 'jsonwebtoken';
import { createHmac } from 'node:crypto';
import type { Request, RequestHandler } from 'express';
import { HttpError } from './authorization';

// Primitivas de seguridad de la sesión: secreto y tokens JWT, lista de revocación, límite de
// intentos y el middleware requireAuth. No conocen la base de datos ni las rutas: las cuentas se
// consultan con AuthService (services/auth.service.ts) y las rutas viven en routes/auth.routes.ts.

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

/** Lo que requireAuth necesita saber de la cuenta dueña del token. */
export interface Account {
  contrasena: string;
  identity: Identity;
}

export type RevocationList = ReturnType<typeof createRevocationList>;

const JWT_EXPIRES_IN = '8h';
export const cookieName = 'rpg_session';
export const sessionDuration = 8 * 60 * 60 * 1000;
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
export function jwtSecret(): string {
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

export function tokenFromRequest(req: Request): string | undefined {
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
export function createRevocationList() {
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
export function createRateLimiter(): RequestHandler {
  const attempts = new Map<string, { count: number; expires: number }>();
  return (req, _res, next) => {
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
      throw new HttpError(429, 'Demasiados intentos. Probá en 15 minutos.');
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// Middleware de sesión
// ---------------------------------------------------------------------------

/**
 * Exige un token válido, no revocado y emitido con la contraseña actual, y deja la identidad en
 * req.identity. `findAccount` trae la cuenta y sus roles en una sola consulta.
 */
export function createRequireAuth(
  findAccount: (idUsuario: number) => Promise<Account | null>,
  revokedTokens: RevocationList,
): RequestHandler {
  return async (req, _res, next) => {
    // app.ts monta requireAuth en /api y otra vez en cada recurso (/api/partidas, ...): si este
    // mismo request ya fue autenticado no se repite la verificación ni la consulta.
    if (req.identity) {
      next();
      return;
    }
    const token = tokenFromRequest(req);
    if (!token || revokedTokens.has(token)) {
      throw new HttpError(401, 'Iniciá sesión para continuar');
    }

    let payload: TokenPayload;
    try {
      payload = verificarToken(token);
    } catch {
      throw new HttpError(401, sesionExpirada);
    }

    const account = await findAccount(payload.idUsuario);
    if (!account || versionContrasena(account.contrasena) !== payload.pwv) {
      revokedTokens.add(token, payload.exp);
      throw new HttpError(401, sesionExpirada);
    }

    req.identity = account.identity;
    next();
  };
}
