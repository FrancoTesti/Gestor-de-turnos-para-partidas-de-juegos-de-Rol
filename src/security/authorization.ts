// Reglas de autorización. Todo rechazo se lanza como HttpError y lo responde el middleware
// de errores (Express 5 también le reenvía los rechazos de los middlewares async).
import type { RequestHandler } from 'express';
import { EntityManager } from '@mikro-orm/core';
import { Personaje } from '../entities/Character.entity';
import { Partida } from '../entities/Match.entity';
import { Objeto } from '../entities/Item.entity';
import { Tienda } from '../entities/Shop.entity';
import { z } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const idSchema = z.number().int().positive().max(2147483647);

// Único parser de IDs de ruta: devuelve un entero positivo válido o lanza HttpError 400.
export function routeId(value: string | string[] | undefined): number {
  const text = Array.isArray(value) ? value[0] : value;
  const parsed = idSchema.safeParse(text && /^\d+$/.test(text) ? Number(text) : undefined);
  if (!parsed.success) throw new HttpError(400, 'ID inválido');
  return parsed.data;
}

export async function ownedCharacter(em: EntityManager, id: number, userId: number) {
  const personaje = await em.findOne(
    Personaje,
    { idPersonaje: id },
    { populate: ['jugador.usuario', 'partida', 'clase'] },
  );
  if (!personaje) throw new HttpError(404, 'Personaje no encontrado');
  if (personaje.jugador.usuario.idUsuario !== userId)
    throw new HttpError(403, 'Ese personaje pertenece a otro jugador');
  return personaje;
}

export async function hostedGame(em: EntityManager, id: number, userId: number) {
  const partida = await em.findOne(Partida, { idPartida: id }, { populate: ['anfitrion.usuario'] });
  if (!partida) throw new HttpError(404, 'Partida no encontrada');
  if (partida.anfitrion.usuario.idUsuario !== userId)
    throw new HttpError(403, 'Solo el anfitrión de esta partida puede modificarla');
  return partida;
}

export const requireAnfitrion: RequestHandler = (req, _res, next) => {
  if (!req.identity?.anfitrion)
    throw new HttpError(403, 'El catálogo lo administran los anfitriones');
  next();
};

export const requireOwnUser =
  (paramName: string = 'id'): RequestHandler =>
  (req, _res, next) => {
    if (routeId(req.params[paramName]) !== req.identity?.idUsuario)
      throw new HttpError(403, 'Solo podés modificar tu propia cuenta');
    next();
  };

export const requireCreateUserAsAnfitrion: RequestHandler = (req, _res, next) => {
  if (!req.identity?.anfitrion) throw new HttpError(403, 'Solo podés modificar tu propia cuenta');
  next();
};

export const requireOwnProfile =
  (paramName: string = 'id'): RequestHandler =>
  (req, _res, next) => {
    const id = req.params[paramName] ? routeId(req.params[paramName]) : req.body.idUsuario;
    if (id !== req.identity?.idUsuario)
      throw new HttpError(403, 'Solo podés modificar tu propio perfil');
    next();
  };

export const requireCreateOwnProfile: RequestHandler = (req, _res, next) => {
  if (req.body.idUsuario !== req.identity?.idUsuario)
    throw new HttpError(403, 'Solo podés modificar tu propio perfil');
  next();
};

export const anfitrionPutProtection: RequestHandler = (req, _res, next) => {
  if (req.method === 'PUT')
    throw new HttpError(403, 'El karma y la cantidad de partidas se calculan en el servidor');
  next();
};

export const requireOwnJugadorForPersonaje: RequestHandler = (req, _res, next) => {
  if (!req.identity?.jugador || req.body.idUsuarioJugador !== req.identity.idUsuario) {
    throw new HttpError(403, 'Creá un personaje para tu propio jugador');
  }
  req.body = { ...req.body, dinero: 100, xp: 0, nivel: 1 };
  next();
};

const editableCharacterFields = ['nombreFicticio', 'raza', 'idClase'];

export const requireOwnedCharacterMiddleware =
  (em: EntityManager, paramName: string = 'id'): RequestHandler =>
  async (req, _res, next) => {
    await ownedCharacter(em, routeId(req.params[paramName]), req.identity!.idUsuario);
    if (
      req.method === 'PUT' &&
      Object.keys(req.body).some((field) => !editableCharacterFields.includes(field))
    ) {
      throw new HttpError(
        403,
        'Solo podés editar nombre, raza y clase; la progresión se obtiene en misiones',
      );
    }
    next();
  };

export const requireHostedGameMiddleware =
  (em: EntityManager, paramName: string = 'id'): RequestHandler =>
  async (req, _res, next) => {
    await hostedGame(em, routeId(req.params[paramName]), req.identity!.idUsuario);
    next();
  };

export const requireAnfitrionForPartida: RequestHandler = (req, _res, next) => {
  if (!req.identity?.anfitrion || req.body.idUsuarioAnfitrion !== req.identity.idUsuario) {
    throw new HttpError(403, 'Creá partidas como tu propio anfitrión');
  }
  next();
};

export const requireHostedShopMiddleware =
  (em: EntityManager): RequestHandler =>
  async (req, _res, next) => {
    if (!req.identity?.anfitrion) {
      throw new HttpError(403, 'El catálogo lo administran los anfitriones');
    }
    if (req.params.id && typeof em.findOne === 'function') {
      const tienda = await em.findOne(
        Tienda,
        { idTienda: routeId(req.params.id) },
        { populate: ['partida.anfitrion.usuario'] },
      );
      if (
        tienda?.partida &&
        tienda.partida.anfitrion.usuario.idUsuario !== req.identity.idUsuario
      ) {
        throw new HttpError(403, 'Solo el anfitrión de esta partida puede modificar sus tiendas');
      }
    }
    if (
      req.body?.idPartida !== undefined &&
      req.body?.idPartida !== null &&
      typeof em.findOne === 'function'
    ) {
      const idPartida = Number(req.body.idPartida);
      if (Number.isInteger(idPartida) && idPartida > 0) {
        await hostedGame(em, idPartida, req.identity.idUsuario);
      }
    }
    next();
  };

export const protectObjetoModifications =
  (em: EntityManager, paramName: string = 'id'): RequestHandler =>
  async (req, _res, next) => {
    const objeto = await em.findOne(Objeto, { idObjeto: routeId(req.params[paramName]) });
    if (objeto?.inventario)
      throw new HttpError(
        409,
        'Un objeto adquirido solo puede moverse mediante el inventario o una venta',
      );
    next();
  };

export const requireOwnedCharacterForCompra =
  (em: EntityManager): RequestHandler =>
  async (req, _res, next) => {
    if (req.identity?.anfitrion) {
      throw new HttpError(403, 'Los anfitriones no pueden comprar objetos de la tienda');
    }
    await ownedCharacter(em, idSchema.parse(req.body.idPersonaje), req.identity!.idUsuario);
    next();
  };
