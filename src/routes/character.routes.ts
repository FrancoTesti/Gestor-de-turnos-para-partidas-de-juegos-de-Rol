import { Router } from 'express';
import { EntityManager } from '@mikro-orm/core';
import { CharacterController } from '../controllers/character.controller';
import { CharacterService } from '../services/character.service';
import {
  requireOwnJugadorForPersonaje,
  requireOwnedCharacterMiddleware,
} from '../security/authorization';

export function createCharacterRouter(em: EntityManager): Router {
  const router = Router();
  const service = new CharacterService(em);
  const controller = new CharacterController(service);

  router.get('/', (req, res) => controller.getAll(req, res));
  router.get('/:id', (req, res) => controller.getById(req, res));

  router.post('/', requireOwnJugadorForPersonaje, (req, res) =>
    controller.createCharacter(req, res),
  );
  router.put('/:id', requireOwnedCharacterMiddleware(em, 'id'), (req, res) =>
    controller.updateCharacter(req, res),
  );
  router.delete('/:id', requireOwnedCharacterMiddleware(em, 'id'), (req, res) =>
    controller.deleteCharacter(req, res),
  );

  return router;
}
