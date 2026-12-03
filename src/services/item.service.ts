import { EntityManager, LockMode } from '@mikro-orm/core';
import { Inventario } from '../entities/Inventory.entity';
import { Objeto } from '../entities/Item.entity';
import { Personaje } from '../entities/Character.entity';
import { Tienda } from '../entities/Shop.entity';
import { ErrorValidacion as ErrorValidacionObjeto, validatePayload } from '../shared/validate';
import { buyItemSchema } from '../schemas/item.schema';
import { calculateValueByLevel } from './item.rules';
import type {
  ActualizarObjetoDTO,
  ComprarObjetoDTO,
  CrearObjetoDTO,
  ObjetoPublicoDTO,
  ResultadoCompraObjetoDTO,
} from '../types/item.dto';

export class ObjetoNoEncontradoError extends Error {
  constructor() {
    super('Objeto no encontrado');
    this.name = 'ObjetoNoEncontradoError';
  }
}
export const ItemNotFoundError = ObjetoNoEncontradoError;
export type ItemNotFoundError = ObjetoNoEncontradoError;

export class ObjetoNoDisponibleError extends Error {
  constructor() {
    super('El objeto no está disponible para comprar');
    this.name = 'ObjetoNoDisponibleError';
  }
}
export const ItemNotAvailableError = ObjetoNoDisponibleError;
export type ItemNotAvailableError = ObjetoNoDisponibleError;

export class PersonajeNoEncontradoError extends Error {
  constructor() {
    super('Personaje no encontrado');
    this.name = 'PersonajeNoEncontradoError';
  }
}
export const CharacterNotFoundError = PersonajeNoEncontradoError;
export type CharacterNotFoundError = PersonajeNoEncontradoError;

export class InventarioNoEncontradoError extends Error {
  constructor() {
    super('El inventario indicado no pertenece al personaje');
    this.name = 'InventarioNoEncontradoError';
  }
}
export const InventoryNotFoundError = InventarioNoEncontradoError;
export type InventoryNotFoundError = InventarioNoEncontradoError;

export class DineroInsuficienteError extends Error {
  constructor() {
    super('El personaje no tiene dinero suficiente');
    this.name = 'DineroInsuficienteError';
  }
}
export const InsufficientMoneyError = DineroInsuficienteError;
export type InsufficientMoneyError = DineroInsuficienteError;

export class InventarioLlenoError extends Error {
  constructor() {
    super('El inventario no tiene espacio disponible');
    this.name = 'InventarioLlenoError';
  }
}
export const InventoryFullError = InventarioLlenoError;
export type InventoryFullError = InventarioLlenoError;

export class PosicionOcupadaError extends Error {
  constructor() {
    super('La posición elegida ya está ocupada');
    this.name = 'PosicionOcupadaError';
  }
}
export const PositionOccupiedError = PosicionOcupadaError;
export type PositionOccupiedError = PosicionOcupadaError;

export class NivelInsuficienteError extends Error {
  constructor() {
    super('El nivel del personaje es insuficiente para comprar este objeto');
    this.name = 'NivelInsuficienteError';
  }
}
export const InsufficientLevelError = NivelInsuficienteError;
export type InsufficientLevelError = NivelInsuficienteError;

export class ObjetoService {
  private em: EntityManager;

  constructor(em: EntityManager) {
    this.em = em;
  }

  async getAll(): Promise<ObjetoPublicoDTO[]> {
    const objetos = await this.em.find(
      Objeto,
      {},
      { populate: ['tienda', 'inventario.personaje'], orderBy: { nombre: 'ASC' } },
    );
    return objetos.map((objeto) => this.toPublicItem(objeto));
  }

  async getById(id: number): Promise<ObjetoPublicoDTO | null> {
    const objeto = await this.em.findOne(
      Objeto,
      { idObjeto: id },
      { populate: ['tienda', 'inventario.personaje'] },
    );
    return objeto ? this.toPublicItem(objeto) : null;
  }

  async createItem(data: CrearObjetoDTO): Promise<ObjetoPublicoDTO> {
    let tienda: Tienda | null = null;
    if (data.idTienda != null) {
      tienda = await this.em.findOne(Tienda, { idTienda: data.idTienda });
      if (!tienda) throw new ErrorValidacionObjeto('La tienda indicada no existe');
    }

    const objeto = this.em.create(Objeto, {
      nombre: data.nombre,
      descripcion: data.descripcion,
      tipoObjeto: data.tipoObjeto,
      valor: data.valor,
      nivelObjeto: data.nivelObjeto,
      esUnico: data.esUnico ?? false,
      posicion: data.posicion ?? 0,
      tienda,
    });

    await this.em.flush();
    return this.toPublicItem(objeto);
  }

  async updateItem(id: number, data: ActualizarObjetoDTO): Promise<ObjetoPublicoDTO | null> {
    const objeto = await this.em.findOne(Objeto, { idObjeto: id });
    if (!objeto) return null;

    if (objeto.inventario)
      throw new ErrorValidacionObjeto('No se puede editar un objeto dentro de un inventario');

    if (data.idTienda !== undefined) {
      objeto.tienda = data.idTienda
        ? await this.em.findOne(Tienda, { idTienda: data.idTienda })
        : null;
      if (data.idTienda && !objeto.tienda)
        throw new ErrorValidacionObjeto('La tienda indicada no existe');
    }

    if (data.nombre !== undefined) objeto.nombre = data.nombre;
    if (data.descripcion !== undefined) objeto.descripcion = data.descripcion;
    if (data.tipoObjeto !== undefined) objeto.tipoObjeto = data.tipoObjeto;
    if (data.valor !== undefined) {
      objeto.valor = data.valor;
    } else if (data.nivelObjeto !== undefined && data.nivelObjeto > objeto.nivelObjeto) {
      objeto.valor = calculateValueByLevel(objeto.valor, data.nivelObjeto, objeto.nivelObjeto);
    }
    if (data.nivelObjeto !== undefined) objeto.nivelObjeto = data.nivelObjeto;
    if (data.esUnico !== undefined) objeto.esUnico = data.esUnico;
    if (data.posicion !== undefined) objeto.posicion = data.posicion;

    await this.em.flush();
    return this.toPublicItem(objeto);
  }

  async deleteItem(id: number): Promise<boolean> {
    const objeto = await this.em.findOne(Objeto, { idObjeto: id });
    if (!objeto) return false;

    await this.em.removeAndFlush(objeto);
    return true;
  }

  async getSuggestedItems(idClase: number): Promise<ObjetoPublicoDTO[]> {
    // "inventario: null" va en el WHERE: la base devuelve solo los objetos que siguen en la tienda
    // (antes se traían todos los de la clase y se descartaban en memoria los que ya estaban en un inventario).
    const objetos = await this.em.find(
      Objeto,
      { tienda: { clase: { idClase } }, inventario: null },
      { populate: ['tienda', 'inventario.personaje'] },
    );
    return objetos.map((objeto) => this.toPublicItem(objeto));
  }

  async buyItem(idObjeto: number, data: ComprarObjetoDTO): Promise<ResultadoCompraObjetoDTO> {
    data = validatePayload(buyItemSchema, data);
    return this.em.transactional(async (em) => {
      const objeto = await em.findOne(
        Objeto,
        { idObjeto },
        // select-in: PostgreSQL no admite FOR UPDATE sobre el lado opcional de un LEFT JOIN (tienda / inventario).
        {
          populate: ['tienda', 'inventario.personaje'],
          strategy: 'select-in',
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
        // para eivtar compras duplicadas
      );
      if (!objeto) throw new ObjetoNoEncontradoError();
      if (!objeto.tienda || objeto.inventario) throw new ObjetoNoDisponibleError();

      const personaje = await em.findOne(
        Personaje,
        { idPersonaje: data.idPersonaje },
        { populate: ['partida'], lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!personaje) throw new PersonajeNoEncontradoError();
      if (personaje.nivel < objeto.nivelObjeto) throw new NivelInsuficienteError();

      await this.assertUniqueItemNotOwnedInMatch(em, objeto, personaje);

      const inventario = await em.findOne(
        Inventario,
        { personaje, numInventario: data.numInventario },
        { populate: ['personaje'], lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!inventario) throw new InventarioNoEncontradoError();
      if (data.posicion !== undefined && data.posicion >= inventario.cantidadEspacio) {
        throw new ErrorValidacionObjeto(
          'La posición debe ser menor que la capacidad del inventario',
        );
      }
      if (personaje.dinero < objeto.valor) throw new DineroInsuficienteError();

      const posicionDestino = await this.resolveTargetPosition(em, inventario, data.posicion);

      personaje.dinero -= objeto.valor;
      const objetoComprado = this.placeItemInInventory(em, objeto, inventario, posicionDestino);
      await em.flush();

      return {
        objeto: this.toPublicItem(objetoComprado),
        idPersonaje: personaje.idPersonaje,
        numInventario: inventario.numInventario,
        dineroRestante: personaje.dinero,
      };
    });
  }

  // Un objeto único no puede estar dos veces en la misma partida.
  private async assertUniqueItemNotOwnedInMatch(
    em: EntityManager,
    objeto: Objeto,
    personaje: Personaje,
  ): Promise<void> {
    if (!objeto.esUnico || !personaje.partida) return;

    const objetoExistente = await em.findOne(Objeto, {
      nombre: objeto.nombre,
      esUnico: true,
      inventario: { personaje: { partida: { idPartida: personaje.partida.idPartida } } },
    });
    if (objetoExistente) {
      throw new ErrorValidacionObjeto(
        `El objeto único '${objeto.nombre}' ya pertenece a un personaje de esta partida`,
      );
    }
  }

  // Devuelve la posición donde se guardará el objeto: la pedida (si está libre) o la primera libre.
  // Una sola consulta trae y bloquea los objetos del inventario; con ella se valida el cupo y la posición
  // (antes eran un COUNT más un SELECT sobre el mismo inventario).
  private async resolveTargetPosition(
    em: EntityManager,
    inventario: Inventario,
    posicionPedida: number | undefined,
  ): Promise<number> {
    const objetosInventario = await em.find(
      Objeto,
      { inventario },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (objetosInventario.length >= inventario.cantidadEspacio) throw new InventarioLlenoError();

    const posicionesOcupadas = new Set(
      objetosInventario.map((objetoGuardado) => objetoGuardado.posicion),
    );
    if (posicionPedida !== undefined) {
      if (posicionesOcupadas.has(posicionPedida)) throw new PosicionOcupadaError();
      return posicionPedida;
    }

    for (let posicion = 0; posicion < inventario.cantidadEspacio; posicion++) {
      if (!posicionesOcupadas.has(posicion)) return posicion;
    }
    throw new InventarioLlenoError();
  }

  // Un objeto único se mueve de la tienda al inventario; uno común queda en la tienda y se entrega una copia.
  private placeItemInInventory(
    em: EntityManager,
    objeto: Objeto,
    inventario: Inventario,
    posicion: number,
  ): Objeto {
    if (objeto.esUnico) {
      objeto.tienda = null;
      objeto.inventario = inventario;
      objeto.posicion = posicion;
      return objeto;
    }

    return em.create(Objeto, {
      nombre: objeto.nombre,
      descripcion: objeto.descripcion,
      tipoObjeto: objeto.tipoObjeto,
      valor: objeto.valor,
      nivelObjeto: objeto.nivelObjeto,
      esUnico: false,
      posicion,
      tienda: null,
      inventario,
    });
  }

  private toPublicItem(objeto: Objeto): ObjetoPublicoDTO {
    return {
      idObjeto: objeto.idObjeto,
      nombre: objeto.nombre,
      descripcion: objeto.descripcion,
      tipoObjeto: objeto.tipoObjeto,
      valor: objeto.valor,
      nivelObjeto: objeto.nivelObjeto,
      esUnico: objeto.esUnico ?? false,
      idTienda: objeto.tienda ? objeto.tienda.idTienda : null,
      idPersonaje: objeto.inventario ? objeto.inventario.personaje.idPersonaje : null,
      numInventario: objeto.inventario ? objeto.inventario.numInventario : null,
      posicion: objeto.posicion,
    };
  }
}

export { ObjetoService as ItemService };
