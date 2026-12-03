import type { Request, Response } from 'express';
import { MatchService } from '../services/match.service';
import { HttpError, routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { createMatchSchema, updateMatchSchema } from '../schemas/match.schema';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class MatchController {
  constructor(private matchService: MatchService) {}

  async getAll(_req: Request, res: Response): Promise<void> {
    res.json(await this.matchService.getAll());
  }

  async getActive(_req: Request, res: Response): Promise<void> {
    res.json(await this.matchService.getActive());
  }

  async getById(req: Request, res: Response): Promise<void> {
    const partida = await this.matchService.getById(routeId(req.params.id));
    if (!partida) throw new HttpError(404, 'Partida no encontrada');
    res.json(partida);
  }

  async createMatch(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createMatchSchema, req.body);
    res.status(201).json(await this.matchService.createMatch(data));
  }

  async updateMatch(req: Request, res: Response): Promise<void> {
    const id = routeId(req.params.id);
    const data = validatePayload(updateMatchSchema, req.body);
    const partida = await this.matchService.updateMatch(id, data);
    if (!partida) throw new HttpError(404, 'Partida no encontrada');
    res.json(partida);
  }

  async deleteMatch(req: Request, res: Response): Promise<void> {
    const eliminado = await this.matchService.deleteMatch(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Partida no encontrada');
    res.status(204).send();
  }
}
