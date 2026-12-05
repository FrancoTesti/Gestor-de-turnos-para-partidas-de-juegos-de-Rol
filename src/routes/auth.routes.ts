import { Router } from 'express';
import { EntityManager } from '@mikro-orm/core';
import { AuthController } from '../controllers/auth.controller';
import { AuthService } from '../services/auth.service';
import {
  createRateLimiter,
  createRequireAuth,
  createRevocationList,
  jwtSecret,
} from '../security/auth';

// Arma las rutas de /api/auth y el middleware requireAuth que protege al resto de la API.
// Ambos comparten la lista de tokens revocados: un logout invalida el token en todas las rutas.
export function createAuth(em: EntityManager) {
  jwtSecret(); // falla al arrancar, no en el primer login, si falta JWT_SECRET

  const revokedTokens = createRevocationList();
  const service = new AuthService(em);
  const controller = new AuthController(service, revokedTokens);
  const requireAuth = createRequireAuth(
    (idUsuario) => service.findAccount(idUsuario),
    revokedTokens,
  );

  const router = Router();
  router.use(createRateLimiter());
  router.post('/register', (req, res) => controller.register(req, res));
  router.post('/login', (req, res) => controller.login(req, res));
  router.get('/me', requireAuth, (req, res) => controller.me(req, res));
  router.post('/logout', (req, res) => controller.logout(req, res));

  return { router, requireAuth };
}
