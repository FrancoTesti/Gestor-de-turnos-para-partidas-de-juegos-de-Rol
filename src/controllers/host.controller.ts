import type { Request, Response } from 'express';
import { HostService } from '../services/host.service';
import { HttpError, routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { createHostSchema } from '../schemas/host.schema';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class HostController {
  constructor(private hostService: HostService) {}

  async getAll(_req: Request, res: Response): Promise<void> {
    res.json(await this.hostService.getAll());
  }

  async getById(req: Request, res: Response): Promise<void> {
    const anfitrion = await this.hostService.getById(routeId(req.params.id));
    if (!anfitrion) throw new HttpError(404, 'Anfitrión no encontrado');
    res.json(anfitrion);
  }

  async createHost(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createHostSchema, req.body);
    res.status(201).json(await this.hostService.createHost(data));
  }

  async deleteHost(req: Request, res: Response): Promise<void> {
    const eliminado = await this.hostService.deleteHost(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Anfitrión no encontrado');
    res.status(204).send();
  }
}
