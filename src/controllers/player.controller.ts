import type { Request, Response } from 'express';
import { PlayerService } from '../services/player.service';
import { HttpError, routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { createPlayerSchema, updatePlayerSchema } from '../schemas/player.schema';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class PlayerController {
  constructor(private playerService: PlayerService) {}

  async getAll(_req: Request, res: Response): Promise<void> {
    res.json(await this.playerService.getAll());
  }

  async getById(req: Request, res: Response): Promise<void> {
    const jugador = await this.playerService.getById(routeId(req.params.id));
    if (!jugador) throw new HttpError(404, 'Jugador no encontrado');
    res.json(jugador);
  }

  async createPlayer(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createPlayerSchema, req.body);
    res.status(201).json(await this.playerService.createPlayer(data));
  }

  async updatePlayer(req: Request, res: Response): Promise<void> {
    const id = routeId(req.params.id);
    const data = validatePayload(updatePlayerSchema, req.body);
    const jugador = await this.playerService.updatePlayer(id, data);
    if (!jugador) throw new HttpError(404, 'Jugador no encontrado');
    res.json(jugador);
  }

  async deletePlayer(req: Request, res: Response): Promise<void> {
    const eliminado = await this.playerService.deletePlayer(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Jugador no encontrado');
    res.status(204).send();
  }
}
