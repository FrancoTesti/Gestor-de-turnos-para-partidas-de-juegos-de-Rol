import { Router } from 'express';
import { EntityManager } from '@mikro-orm/core';
import { GameService } from '../services/game.service';
import { GameController } from '../controllers/game.controller';

export function createGameRouter(em: EntityManager): Router {
  const router = Router();
  const service = new GameService(em);
  const controller = new GameController(service);

  // Sesiones
  router.get('/sesiones', (req, res, next) => controller.getSessions(req, res, next));
  router.get('/sesiones/:game/:number', (req, res, next) => controller.getSessionDetail(req, res, next));
  router.post('/sesiones', (req, res, next) => controller.createSession(req, res, next));
  router.put('/sesiones/:game/:number', (req, res, next) => controller.updateSession(req, res, next));
  router.delete('/sesiones/:game/:number', (req, res, next) => controller.deleteSession(req, res, next));
  router.post('/sesiones/:game/:number/jugar', (req, res, next) => controller.playSession(req, res, next));
  router.post('/sesiones/:game/:number/finalizar', (req, res, next) => controller.finishSession(req, res, next));
  router.post('/sesiones/:game/:number/calificar', (req, res, next) => controller.rateSession(req, res, next));

  // Misiones
  router.get('/misiones', (req, res, next) => controller.getMissions(req, res, next));
  router.get('/misiones/:game/:number/:mission', (req, res, next) => controller.getMissionDetail(req, res, next));
  router.post('/misiones', (req, res, next) => controller.createMission(req, res, next));
  router.put('/misiones/:game/:number/:mission', (req, res, next) => controller.updateMission(req, res, next));
  router.delete('/misiones/:game/:number/:mission', (req, res, next) => controller.deleteMission(req, res, next));
  router.post('/misiones/:game/:number/:mission/completar', (req, res, next) => controller.completeMission(req, res, next));

  // Inventarios
  router.get('/inventarios', (req, res, next) => controller.getInventories(req, res, next));
  router.get('/inventarios/:character/:number', (req, res, next) => controller.getInventoryDetail(req, res, next));
  router.post('/inventarios', (req, res, next) => controller.createInventory(req, res, next));
  router.put('/inventarios/:character/:number', (req, res, next) => controller.updateInventory(req, res, next));
  router.delete('/inventarios/:character/:number', (req, res, next) => controller.deleteInventory(req, res, next));
  router.post('/inventarios/:character/:number/mover', (req, res, next) => controller.moveObject(req, res, next));

  // Objetos
  router.post('/objetos/:id/vender', (req, res, next) => controller.sellObject(req, res, next));
  router.get('/objetos/sugeridos/:character', (req, res, next) => controller.getSuggestedItems(req, res, next));

  return router;
}

export const crearJuegoRouter = createGameRouter;
