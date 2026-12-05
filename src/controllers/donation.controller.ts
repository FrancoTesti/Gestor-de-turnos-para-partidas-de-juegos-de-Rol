import type { Request, Response } from 'express';
import {
  confirmDonationSchema,
  createDonationSchema,
  selectDonationTitleSchema,
} from '../schemas/donation.schema';
import { routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { DonationService } from '../services/donation.service';

interface MercadoPagoWebhookBody {
  type?: string;
  topic?: string;
  data?: { id?: string | number };
}

function resolveBaseUrl(req: Request): string {
  const configured = process.env.APP_PUBLIC_URL?.trim() || process.env.CORS_ORIGIN?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class DonationController {
  constructor(private donationService: DonationService) {}

  async getOverview(req: Request, res: Response): Promise<void> {
    const casaDolar = typeof req.query.dolar === 'string' ? req.query.dolar : undefined;
    res.json(await this.donationService.getOverview(req.identity!.idUsuario, casaDolar));
  }

  async getLeaderboard(_req: Request, res: Response): Promise<void> {
    res.json(await this.donationService.getLeaderboard());
  }

  async getMySummary(req: Request, res: Response): Promise<void> {
    res.json(await this.donationService.getUserSummary(req.identity!.idUsuario));
  }

  async createPreference(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createDonationSchema, req.body);
    const preference = await this.donationService.createPreference(
      req.identity!.idUsuario,
      data,
      resolveBaseUrl(req),
    );
    res.status(201).json(preference);
  }

  async confirmDonation(req: Request, res: Response): Promise<void> {
    const idDonacion = routeId(req.params.id);
    const data = validatePayload(confirmDonationSchema, req.body ?? {});
    res.json(await this.donationService.confirmDonation(req.identity!.idUsuario, idDonacion, data));
  }

  async selectTitle(req: Request, res: Response): Promise<void> {
    const data = validatePayload(selectDonationTitleSchema, req.body);
    res.json(await this.donationService.selectTitle(req.identity!.idUsuario, data));
  }

  async handleWebhook(req: Request, res: Response): Promise<void> {
    const body = (req.body ?? {}) as MercadoPagoWebhookBody;
    const topic = body.type ?? body.topic ?? String(req.query.topic ?? '');
    const rawId = body.data?.id ?? req.query.id ?? req.query['data.id'];
    if (topic === 'payment' && rawId) {
      await this.donationService.processWebhook(String(rawId));
    }
    res.status(200).json({ received: true });
  }
}
