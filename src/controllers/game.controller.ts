import type { Request, Response, NextFunction } from 'express';
import { GameService } from '../services/game.service';
import { routeId } from '../security/authorization';

export class GameController {
  constructor(private service: GameService) {}

  async getSessions(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const sesiones = await this.service.getSessions();
      res.json(sesiones);
    } catch (error) {
      next(error);
    }
  }

  async getSessionDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const detalle = await this.service.getSessionDetail(
        routeId(req.params.game),
        routeId(req.params.number)
      );
      res.json(detalle);
    } catch (error) {
      next(error);
    }
  }

  async createSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const sesion = await this.service.saveSession(req.identity!.idUsuario, req.body);
      res.status(201).json(sesion);
    } catch (error) {
      next(error);
    }
  }

  async updateSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actualizada = await this.service.saveSession(
        req.identity!.idUsuario,
        {
          ...req.body,
          idPartida: routeId(req.params.game),
          numSesion: routeId(req.params.number),
        },
        true
      );
      res.json(actualizada);
    } catch (error) {
      next(error);
    }
  }

  async deleteSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.service.deleteSession(
        req.identity!.idUsuario,
        routeId(req.params.game),
        routeId(req.params.number)
      );
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  }

  async playSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const resultado = await this.service.play(
        req.identity!.idUsuario,
        routeId(req.params.game),
        routeId(req.params.number),
        req.body
      );
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  }

  async finishSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const resultado = await this.service.finish(
        req.identity!.idUsuario,
        routeId(req.params.game),
        routeId(req.params.number)
      );
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  }

  async rateSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const resultado = await this.service.rate(
        req.identity!.idUsuario,
        routeId(req.params.game),
        routeId(req.params.number),
        req.body
      );
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  }

  async getMissions(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const misiones = await this.service.getMissions();
      res.json(misiones);
    } catch (error) {
      next(error);
    }
  }

  async getMissionDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const mision = await this.service.getMissionDetail(
        routeId(req.params.game),
        routeId(req.params.number),
        routeId(req.params.mission)
      );
      res.json(mision);
    } catch (error) {
      next(error);
    }
  }

  async createMission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const mision = await this.service.saveMission(req.identity!.idUsuario, req.body);
      res.status(201).json(mision);
    } catch (error) {
      next(error);
    }
  }

  async updateMission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actualizada = await this.service.saveMission(
        req.identity!.idUsuario,
        {
          ...req.body,
          idPartida: routeId(req.params.game),
          numSesion: routeId(req.params.number),
          numMision: routeId(req.params.mission),
        },
        true
      );
      res.json(actualizada);
    } catch (error) {
      next(error);
    }
  }

  async deleteMission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.service.deleteMission(
        req.identity!.idUsuario,
        routeId(req.params.game),
        routeId(req.params.number),
        routeId(req.params.mission)
      );
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  }

  async completeMission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const resultado = await this.service.completeMission(
        req.identity!.idUsuario,
        routeId(req.params.game),
        routeId(req.params.number),
        routeId(req.params.mission),
        req.body
      );
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  }

  async getInventories(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const inventarios = await this.service.getInventories(req.identity!.idUsuario);
      res.json(inventarios);
    } catch (error) {
      next(error);
    }
  }

  async getInventoryDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const detalle = await this.service.getInventoryDetail(
        req.identity!.idUsuario,
        routeId(req.params.character),
        routeId(req.params.number)
      );
      res.json(detalle);
    } catch (error) {
      next(error);
    }
  }

  async createInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const inventario = await this.service.saveInventory(req.identity!.idUsuario, req.body);
      res.status(201).json(inventario);
    } catch (error) {
      next(error);
    }
  }

  async updateInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const actualizado = await this.service.saveInventory(
        req.identity!.idUsuario,
        {
          ...req.body,
          idPersonaje: routeId(req.params.character),
          numInventario: routeId(req.params.number),
        },
        true
      );
      res.json(actualizado);
    } catch (error) {
      next(error);
    }
  }

  async deleteInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.service.deleteInventory(
        req.identity!.idUsuario,
        routeId(req.params.character),
        routeId(req.params.number)
      );
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  }

  async moveObject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const resultado = await this.service.moveObject(
        req.identity!.idUsuario,
        routeId(req.params.character),
        routeId(req.params.number),
        req.body
      );
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  }

  async sellObject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const resultado = await this.service.sell(
        req.identity!.idUsuario,
        routeId(req.params.id),
        req.body
      );
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  }

  async getSuggestedItems(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const items = await this.service.getSuggestedItems(
        req.identity!.idUsuario,
        routeId(req.params.character)
      );
      res.json(items);
    } catch (error) {
      next(error);
    }
  }
}

export const JuegoController = GameController;
