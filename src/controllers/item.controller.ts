import type { Request, Response } from 'express';
import { ItemService } from '../services/item.service';
import { HttpError, routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { createItemSchema, updateItemSchema, buyItemSchema } from '../schemas/item.schema';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class ItemController {
  constructor(private itemService: ItemService) {}

  async getAll(_req: Request, res: Response): Promise<void> {
    res.json(await this.itemService.getAll());
  }

  async getById(req: Request, res: Response): Promise<void> {
    const objeto = await this.itemService.getById(routeId(req.params.id));
    if (!objeto) throw new HttpError(404, 'Objeto no encontrado');
    res.json(objeto);
  }

  async createItem(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createItemSchema, req.body);
    res.status(201).json(await this.itemService.createItem(data));
  }

  async updateItem(req: Request, res: Response): Promise<void> {
    const id = routeId(req.params.id);
    const data = validatePayload(updateItemSchema, req.body);
    const objeto = await this.itemService.updateItem(id, data);
    if (!objeto) throw new HttpError(404, 'Objeto no encontrado');
    res.json(objeto);
  }

  async deleteItem(req: Request, res: Response): Promise<void> {
    const eliminado = await this.itemService.deleteItem(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Objeto no encontrado');
    res.status(204).send();
  }

  async buyItem(req: Request, res: Response): Promise<void> {
    const id = routeId(req.params.id);
    const data = validatePayload(buyItemSchema, req.body);
    res.json(await this.itemService.buyItem(id, data));
  }

  async getSuggestedItems(req: Request, res: Response): Promise<void> {
    res.json(await this.itemService.getSuggestedItems(routeId(req.params.idClase)));
  }
}
