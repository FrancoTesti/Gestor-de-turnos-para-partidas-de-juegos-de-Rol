import type { Request, Response } from 'express';
import { CharacterService } from '../services/character.service';
import { HttpError, routeId } from '../security/authorization';
import { validatePayload } from '../shared/validate';
import { createCharacterSchema, updateCharacterSchema } from '../schemas/character.schema';

// Los errores se lanzan: el middleware central (shared/error-handler) arma la respuesta.
export class CharacterController {
  constructor(private characterService: CharacterService) {}

  async getAll(req: Request, res: Response): Promise<void> {
    const idClase = Number(req.query.idClase);
    res.json(await this.characterService.getAll(idClase ? { idClase } : undefined));
  }

  async getById(req: Request, res: Response): Promise<void> {
    const personaje = await this.characterService.getById(routeId(req.params.id));
    if (!personaje) throw new HttpError(404, 'Personaje no encontrado');
    res.json(personaje);
  }

  async createCharacter(req: Request, res: Response): Promise<void> {
    const data = validatePayload(createCharacterSchema, req.body);
    res.status(201).json(await this.characterService.createCharacter(data));
  }

  async updateCharacter(req: Request, res: Response): Promise<void> {
    const id = routeId(req.params.id);
    const data = validatePayload(updateCharacterSchema, req.body);
    const personaje = await this.characterService.updateCharacter(id, data);
    if (!personaje) throw new HttpError(404, 'Personaje no encontrado');
    res.json(personaje);
  }

  async deleteCharacter(req: Request, res: Response): Promise<void> {
    const eliminado = await this.characterService.deleteCharacter(routeId(req.params.id));
    if (!eliminado) throw new HttpError(404, 'Personaje no encontrado');
    res.status(204).send();
  }
}
