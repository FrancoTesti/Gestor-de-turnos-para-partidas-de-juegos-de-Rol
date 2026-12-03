import type { Request, Response } from 'express';
import { ShopService } from '../services/shop.service';
import { HttpError, routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { createShopSchema, updateShopSchema } from '../schemas/shop.schema';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class ShopController {
  constructor(private shopService: ShopService) {}

  async getAll(req: Request, res: Response): Promise<void> {
    const idPartida = Number(req.query.idPartida);
    res.json(await this.shopService.getAll(idPartida ? { idPartida } : undefined));
  }

  async getById(req: Request, res: Response): Promise<void> {
    const tienda = await this.shopService.getById(routeId(req.params.id));
    if (!tienda) throw new HttpError(404, 'Tienda no encontrada');
    res.json(tienda);
  }

  async createShop(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createShopSchema, req.body);
    res.status(201).json(await this.shopService.createShop(data));
  }

  async updateShop(req: Request, res: Response): Promise<void> {
    const id = routeId(req.params.id);
    const data = validatePayload(updateShopSchema, req.body);
    const tienda = await this.shopService.updateShop(id, data);
    if (!tienda) throw new HttpError(404, 'Tienda no encontrada');
    res.json(tienda);
  }

  async deleteShop(req: Request, res: Response): Promise<void> {
    const eliminado = await this.shopService.deleteShop(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Tienda no encontrada');
    res.status(204).send();
  }
}
