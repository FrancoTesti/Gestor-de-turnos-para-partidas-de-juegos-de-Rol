import { EntityManager } from '@mikro-orm/core';
import { Router } from 'express';
import { MatchController } from '../controllers/match.controller';
import { MatchService } from '../services/match.service';
import { requireAnfitrionForPartida, requireHostedGameMiddleware } from '../security/authorization';

export function createMatchRouter(em: EntityManager): Router {
  const router = Router();
  const service = new MatchService(em);
  const controller = new MatchController(service);

  router.get('/', (req, res) => controller.getAll(req, res));
  router.get('/activas', (req, res) => controller.getActive(req, res));
  router.get('/:id', (req, res) => controller.getById(req, res));

  router.post('/', requireAnfitrionForPartida, (req, res) => controller.createMatch(req, res));
  router.put('/:id', requireHostedGameMiddleware(em, 'id'), (req, res) =>
    controller.updateMatch(req, res),
  );
  router.delete('/:id', requireHostedGameMiddleware(em, 'id'), (req, res) =>
    controller.deleteMatch(req, res),
  );

  return router;
}
