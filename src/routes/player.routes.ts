import { EntityManager } from '@mikro-orm/core';
import { Router } from 'express';
import { PlayerController } from '../controllers/player.controller';
import { PlayerService } from '../services/player.service';
import { requireOwnProfile, requireCreateOwnProfile } from '../security/authorization';

export function createPlayerRouter(em: EntityManager): Router {
  const router = Router();
  const service = new PlayerService(em);
  const controller = new PlayerController(service);

  router.get('/', (req, res) => controller.getAll(req, res));
  router.get('/:id', (req, res) => controller.getById(req, res));
  router.post('/', requireCreateOwnProfile, (req, res) => controller.createPlayer(req, res));
  router.put('/:id', requireOwnProfile('id'), (req, res) => controller.updatePlayer(req, res));
  router.delete('/:id', requireOwnProfile('id'), (req, res) => controller.deletePlayer(req, res));

  return router;
}
