import { Router } from 'express';
import { EntityManager } from '@mikro-orm/core';
import { GameService } from '../services/game.service';
import { GameController } from '../controllers/game.controller';

export function createGameRouter(em: EntityManager): Router {
  const router = Router();
  const service = new GameService(em);
  const controller = new GameController(service);

  // Sesiones
  router.get('/sesiones', (req, res) => controller.getSessions(req, res));
  router.get('/sesiones/:game/:number', (req, res) => controller.getSessionDetail(req, res));
  router.post('/sesiones', (req, res) => controller.createSession(req, res));
  router.put('/sesiones/:game/:number', (req, res) => controller.updateSession(req, res));
  router.delete('/sesiones/:game/:number', (req, res) => controller.deleteSession(req, res));
  router.post('/sesiones/:game/:number/jugar', (req, res) => controller.playSession(req, res));
  router.post('/sesiones/:game/:number/finalizar', (req, res) =>
    controller.finishSession(req, res),
  );
  router.post('/sesiones/:game/:number/calificar', (req, res) => controller.rateSession(req, res));

  // Misiones
  router.get('/misiones', (req, res) => controller.getMissions(req, res));
  router.get('/misiones/:game/:number/:mission', (req, res) =>
    controller.getMissionDetail(req, res),
  );
  router.post('/misiones', (req, res) => controller.createMission(req, res));
  router.put('/misiones/:game/:number/:mission', (req, res) => controller.updateMission(req, res));
  router.delete('/misiones/:game/:number/:mission', (req, res) =>
    controller.deleteMission(req, res),
  );
  router.post('/misiones/:game/:number/:mission/completar', (req, res) =>
    controller.completeMission(req, res),
  );

  // Inventarios
  router.get('/inventarios', (req, res) => controller.getInventories(req, res));
  router.get('/inventarios/:character/:number', (req, res) =>
    controller.getInventoryDetail(req, res),
  );
  router.post('/inventarios', (req, res) => controller.createInventory(req, res));
  router.put('/inventarios/:character/:number', (req, res) => controller.updateInventory(req, res));
  router.delete('/inventarios/:character/:number', (req, res) =>
    controller.deleteInventory(req, res),
  );
  router.post('/inventarios/:character/:number/mover', (req, res) =>
    controller.moveObject(req, res),
  );

  // Objetos
  router.post('/objetos/:id/vender', (req, res) => controller.sellObject(req, res));
  router.get('/objetos/sugeridos/:character', (req, res) => controller.getSuggestedItems(req, res));

  return router;
}
