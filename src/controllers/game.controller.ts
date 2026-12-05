import type { Request, Response } from 'express';
import { GameService } from '../services/game.service';
import { routeId } from '../security/authorization';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class GameController {
  constructor(private service: GameService) {}

  async getSessions(req: Request, res: Response): Promise<void> {
    const sesiones = await this.service.getSessions(req.identity!.idUsuario);
    res.json(sesiones);
  }

  async getSessionDetail(req: Request, res: Response): Promise<void> {
    const detalle = await this.service.getSessionDetail(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
    );
    res.json(detalle);
  }

  async createSession(req: Request, res: Response): Promise<void> {
    const sesion = await this.service.saveSession(req.identity!.idUsuario, req.body);
    res.status(201).json(sesion);
  }

  async updateSession(req: Request, res: Response): Promise<void> {
    const actualizada = await this.service.saveSession(
      req.identity!.idUsuario,
      {
        ...req.body,
        idPartida: routeId(req.params.game),
        numSesion: routeId(req.params.number),
      },
      true,
    );
    res.json(actualizada);
  }

  async deleteSession(req: Request, res: Response): Promise<void> {
    await this.service.deleteSession(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
    );
    res.sendStatus(204);
  }

  async playSession(req: Request, res: Response): Promise<void> {
    const resultado = await this.service.play(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
      req.body,
    );
    res.json(resultado);
  }

  async finishSession(req: Request, res: Response): Promise<void> {
    const resultado = await this.service.finish(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
    );
    res.json(resultado);
  }

  async rateSession(req: Request, res: Response): Promise<void> {
    const resultado = await this.service.rate(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
      req.body,
    );
    res.json(resultado);
  }

  async getMissions(req: Request, res: Response): Promise<void> {
    const misiones = await this.service.getMissions(req.identity!.idUsuario);
    res.json(misiones);
  }

  async getMissionDetail(req: Request, res: Response): Promise<void> {
    const mision = await this.service.getMissionDetail(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
      routeId(req.params.mission),
    );
    res.json(mision);
  }

  async createMission(req: Request, res: Response): Promise<void> {
    const mision = await this.service.saveMission(req.identity!.idUsuario, req.body);
    res.status(201).json(mision);
  }

  async updateMission(req: Request, res: Response): Promise<void> {
    const actualizada = await this.service.saveMission(
      req.identity!.idUsuario,
      {
        ...req.body,
        idPartida: routeId(req.params.game),
        numSesion: routeId(req.params.number),
        numMision: routeId(req.params.mission),
      },
      true,
    );
    res.json(actualizada);
  }

  async deleteMission(req: Request, res: Response): Promise<void> {
    await this.service.deleteMission(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
      routeId(req.params.mission),
    );
    res.sendStatus(204);
  }

  async completeMission(req: Request, res: Response): Promise<void> {
    const resultado = await this.service.completeMission(
      req.identity!.idUsuario,
      routeId(req.params.game),
      routeId(req.params.number),
      routeId(req.params.mission),
    );
    res.json(resultado);
  }

  async getInventories(req: Request, res: Response): Promise<void> {
    const inventarios = await this.service.getInventories(req.identity!.idUsuario);
    res.json(inventarios);
  }

  async getInventoryDetail(req: Request, res: Response): Promise<void> {
    const detalle = await this.service.getInventoryDetail(
      req.identity!.idUsuario,
      routeId(req.params.character),
      routeId(req.params.number),
    );
    res.json(detalle);
  }

  async createInventory(req: Request, res: Response): Promise<void> {
    const inventario = await this.service.saveInventory(req.identity!.idUsuario, req.body);
    res.status(201).json(inventario);
  }

  async updateInventory(req: Request, res: Response): Promise<void> {
    const actualizado = await this.service.saveInventory(
      req.identity!.idUsuario,
      {
        ...req.body,
        idPersonaje: routeId(req.params.character),
        numInventario: routeId(req.params.number),
      },
      true,
    );
    res.json(actualizado);
  }

  async deleteInventory(req: Request, res: Response): Promise<void> {
    await this.service.deleteInventory(
      req.identity!.idUsuario,
      routeId(req.params.character),
      routeId(req.params.number),
    );
    res.sendStatus(204);
  }

  async moveObject(req: Request, res: Response): Promise<void> {
    const resultado = await this.service.moveObject(
      req.identity!.idUsuario,
      routeId(req.params.character),
      routeId(req.params.number),
      req.body,
    );
    res.json(resultado);
  }

  async sellObject(req: Request, res: Response): Promise<void> {
    const resultado = await this.service.sell(
      req.identity!.idUsuario,
      routeId(req.params.id),
      req.body,
    );
    res.json(resultado);
  }

  async getSuggestedItems(req: Request, res: Response): Promise<void> {
    const items = await this.service.getSuggestedItems(
      req.identity!.idUsuario,
      routeId(req.params.character),
    );
    res.json(items);
  }
}
