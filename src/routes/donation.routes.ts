import { Router } from 'express';
import { EntityManager } from '@mikro-orm/core';
import { DonationController } from '../controllers/donation.controller';
import { DonationService } from '../services/donation.service';

export function createDonationWebhookRouter(em: EntityManager): Router {
  const router = Router();
  const service = new DonationService(em);
  const controller = new DonationController(service);

  router.post('/', (req, res) => controller.handleWebhook(req, res));

  return router;
}

export function createDonationRouter(em: EntityManager): Router {
  const router = Router();
  const service = new DonationService(em);
  const controller = new DonationController(service);

  router.get('/', (req, res) => controller.getOverview(req, res));
  router.get('/leaderboard', (req, res) => controller.getLeaderboard(req, res));
  router.get('/mi-resumen', (req, res) => controller.getMySummary(req, res));
  router.post('/preferencia', (req, res) => controller.createPreference(req, res));
  router.post('/:id/confirmar', (req, res) => controller.confirmDonation(req, res));
  router.put('/mi-titulo', (req, res) => controller.selectTitle(req, res));

  return router;
}
