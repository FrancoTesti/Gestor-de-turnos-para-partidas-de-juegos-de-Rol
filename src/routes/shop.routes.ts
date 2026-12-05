import { Router } from 'express';
import { EntityManager } from '@mikro-orm/core';
import { ShopController } from '../controllers/shop.controller';
import { ShopService } from '../services/shop.service';
import { requireHostedShopMiddleware } from '../security/authorization';

export function createShopRouter(em: EntityManager): Router {
  const router = Router();
  const service = new ShopService(em);
  const controller = new ShopController(service);

  router.get('/', (req, res) => controller.getAll(req, res));
  router.get('/:id', (req, res) => controller.getById(req, res));
  router.post('/', requireHostedShopMiddleware(em), (req, res) => controller.createShop(req, res));
  router.put('/:id', requireHostedShopMiddleware(em), (req, res) =>
    controller.updateShop(req, res),
  );
  router.delete('/:id', requireHostedShopMiddleware(em), (req, res) =>
    controller.deleteShop(req, res),
  );

  return router;
}
