import type { Request, Response } from 'express';
import { UserService } from '../services/user.service';
import { HttpError, routeId } from '../security/authorization';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
// El body llega validado por el middleware `validate` de las rutas.
export class UserController {
  constructor(private userService: UserService) {}

  async getAll(_req: Request, res: Response): Promise<void> {
    res.json(await this.userService.getAll());
  }

  async getById(req: Request, res: Response): Promise<void> {
    const usuario = await this.userService.getById(routeId(req.params.id));
    if (!usuario) throw new HttpError(404, 'Usuario no encontrado');
    res.json(usuario);
  }

  async createUser(req: Request, res: Response): Promise<void> {
    res.status(201).json(await this.userService.createUser(req.body));
  }

  async updateUser(req: Request, res: Response): Promise<void> {
    const usuario = await this.userService.updateUser(routeId(req.params.id), req.body);
    if (!usuario) throw new HttpError(404, 'Usuario no encontrado para actualizar');
    res.json(usuario);
  }

  async deleteUser(req: Request, res: Response): Promise<void> {
    const eliminado = await this.userService.deleteUser(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Usuario no encontrado');
    res.status(204).send();
  }
}
