import { EntityManager } from '@mikro-orm/core';
import { Router } from 'express';
import { ItemController } from '../controllers/item.controller';
import { ItemService } from '../services/item.service';
import {
  requireAnfitrion,
  protectObjetoModifications,
  requireOwnedCharacterForCompra,
} from '../security/authorization';

export function createItemRouter(em: EntityManager): Router {
  const router = Router();
  const service = new ItemService(em);
  const controller = new ItemController(service);

  router.get('/', (req, res) => controller.getAll(req, res));
  router.get('/sugeridos/clase/:idClase', (req, res) => controller.getSuggestedItems(req, res));
  router.post('/:id/comprar', requireOwnedCharacterForCompra(em), (req, res) =>
    controller.buyItem(req, res),
  );
  router.get('/:id', (req, res) => controller.getById(req, res));

  router.post('/', requireAnfitrion, (req, res) => controller.createItem(req, res));
  router.put('/:id', requireAnfitrion, protectObjetoModifications(em, 'id'), (req, res) =>
    controller.updateItem(req, res),
  );
  router.delete('/:id', requireAnfitrion, protectObjetoModifications(em, 'id'), (req, res) =>
    controller.deleteItem(req, res),
  );

  return router;
}
