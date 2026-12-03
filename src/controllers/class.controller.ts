import type { Request, Response } from 'express';
import { ClassService } from '../services/class.service';
import { HttpError, routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { createClassSchema, updateClassSchema } from '../schemas/class.schema';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class ClassController {
  constructor(private classService: ClassService) {}

  async getAll(_req: Request, res: Response): Promise<void> {
    res.json(await this.classService.getAll());
  }

  async getById(req: Request, res: Response): Promise<void> {
    const clase = await this.classService.getById(routeId(req.params.id));
    if (!clase) throw new HttpError(404, 'Clase no encontrada');
    res.json(clase);
  }

  async createClass(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createClassSchema, req.body);
    res.status(201).json(await this.classService.createClass(data));
  }

  async updateClass(req: Request, res: Response): Promise<void> {
    const id = routeId(req.params.id);
    const data = validatePayload(updateClassSchema, req.body);
    const clase = await this.classService.updateClass(id, data);
    if (!clase) throw new HttpError(404, 'Clase no encontrada');
    res.json(clase);
  }

  async deleteClass(req: Request, res: Response): Promise<void> {
    const eliminado = await this.classService.deleteClass(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Clase no encontrada');
    res.status(204).send();
  }
}
