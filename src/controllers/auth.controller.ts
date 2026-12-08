import type { Request, Response } from 'express';
import { z } from 'zod';
import { crearUsuarioSchema } from '../schemas/user.schema';
import {
  cookieName,
  sessionDuration,
  tokenFromRequest,
  verificarToken,
  type RevocationList,
} from '../security/auth';
import { AuthService } from '../services/auth.service';

const registerSchema = crearUsuarioSchema.extend({ tipo: z.enum(['jugador', 'anfitrion']) });
const loginSchema = z
  .object({
    nickname: z.string().trim().min(1).max(50),
    contrasena: z.string().min(1).max(100),
  })
  .strict();

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/api',
});

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class AuthController {
  constructor(
    private service: AuthService,
    private revokedTokens: RevocationList,
  ) {}

  async register(req: Request, res: Response): Promise<void> {
    const usuario = await this.service.register(registerSchema.parse(req.body));
    res.status(201).json(usuario);
  }

  async login(req: Request, res: Response): Promise<void> {
    const data = loginSchema.parse(req.body);
    const { token, usuario, roles } = await this.service.login(data.nickname, data.contrasena);
    // El token viaja solo en la cookie httpOnly: el JavaScript del navegador nunca lo ve.
    res
      .cookie(cookieName, token, { ...cookieOptions(), maxAge: sessionDuration })
      .json({ usuario, roles });
  }

  async me(req: Request, res: Response): Promise<void> {
    const usuario = await this.service.me(req.identity!.idUsuario);
    res.json({ usuario, roles: req.identity });
  }

  logout(req: Request, res: Response): void {
    const token = tokenFromRequest(req);
    if (token) {
      try {
        this.revokedTokens.add(token, verificarToken(token).exp);
      } catch {
        // Token inválido o vencido: ya no sirve para nada, no hay nada que revocar.
      }
    }
    res.clearCookie(cookieName, cookieOptions()).sendStatus(204);
  }
}
