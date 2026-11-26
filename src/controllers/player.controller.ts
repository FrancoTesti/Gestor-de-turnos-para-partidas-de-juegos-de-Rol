import { type Request, type Response } from 'express';
import { handleControllerError } from '../shared/error-handler';
import {
  PlayerService,
  JugadorService,
} from '../services/player.service';
import { validatePayload } from '../shared/validate';
import { createPlayerSchema, updatePlayerSchema } from '../schemas/player.schema';

import { getId, obtenerId } from '../shared/id';

type IdParams = { id: string };

export class PlayerController {
  private playerService: PlayerService;

  constructor(playerService: PlayerService) {
    this.playerService = playerService;
  }

  // GET /api/jugadores
  async getAll(_req: Request, res: Response): Promise<void> {
    try {
      const jugadores = await this.playerService.getAll();
      res.json(jugadores);
    } catch (error) {
      handleControllerError(error, res, 'Error al obtener jugadores');
    }
  }

  // GET /api/jugadores/:id
  async getById(req: Request<IdParams>, res: Response): Promise<void> {
    const id = getId(req.params.id);
    if (id === null) {
      res.status(400).json({ message: 'ID inválido' });
      return;
    }

    try {
      const jugador = await this.playerService.getById(id);
      if (!jugador) {
        res.status(404).json({ message: 'Jugador no encontrado' });
        return;
      }
      res.json(jugador);
    } catch (error) {
      handleControllerError(error, res, 'Error al obtener el jugador');
    }
  }

  // POST /api/jugadores
  async createPlayer(req: Request, res: Response): Promise<void> {
    try {
      const data = validatePayload(createPlayerSchema, req.body);
      const nuevoJugador = await this.playerService.createPlayer(data);
      res.status(201).json(nuevoJugador);
    } catch (error) {
      handleControllerError(error, res, 'Error al crear el jugador');
    }
  }

  // PUT /api/jugadores/:id
  async updatePlayer(req: Request<IdParams>, res: Response): Promise<void> {
    const id = getId(req.params.id);
    if (id === null) {
      res.status(400).json({ message: 'ID inválido' });
      return;
    }

    try {
      const data = validatePayload(updatePlayerSchema, req.body);
      const actualizado = await this.playerService.updatePlayer(id, data);
      if (!actualizado) {
        res.status(404).json({ message: 'Jugador no encontrado' });
        return;
      }
      res.json(actualizado);
    } catch (error) {
      handleControllerError(error, res, 'Error al actualizar el jugador');
    }
  }

  // DELETE /api/jugadores/:id
  async deletePlayer(req: Request<IdParams>, res: Response): Promise<void> {
    const id = getId(req.params.id);
    if (id === null) {
      res.status(400).json({ message: 'ID inválido' });
      return;
    }

    try {
      const eliminado = await this.playerService.deletePlayer(id);
      if (!eliminado) {
        res.status(404).json({ message: 'Jugador no encontrado' });
        return;
      }
      res.status(204).send();
    } catch (error) {
      handleControllerError(error, res, 'Error al eliminar el jugador');
    }
  }
}

export const JugadorController = PlayerController;
export const responderError = (error: unknown, res: Response, msg: string) => handleControllerError(error, res, msg);
