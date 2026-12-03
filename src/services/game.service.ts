import { EntityManager, LockMode, NotFoundError } from '@mikro-orm/core';
import { z } from 'zod';
import { Sesion } from '../entities/Session.entity';
import { Mision } from '../entities/Mission.entity';
import { Inventario } from '../entities/Inventory.entity';
import { Personaje } from '../entities/Character.entity';
import { PersonajeSesion } from '../entities/CharacterSession.entity';
import { Objeto } from '../entities/Item.entity';
import { Tienda } from '../entities/Shop.entity';
import { Anfitrion } from '../entities/Host.entity';
import { Player } from '../entities/Player.entity';
import { ItemService } from './item.service';
import { HttpError, hostedGame, ownedCharacter, idSchema } from '../security/authorization';
import { saleRange } from './sale.rules';

/**
 * Nota respecto al modelado de recompensas de misión:
 * El diagrama entidad-relación (DER) oficial provisto por la cátedra no define una entidad separada
 * para 'Recompensa', sino que los premios en dinero y XP de las misiones se distribuyen directamente
 * a los personajes participantes (impactando en 'personaje.dinero' y 'personaje.xp') y registrando los
 * acumulados 'dineroOtorgadoAJugadores' y 'xpOtorgadoJugadores' en la tabla 'misiones'.
 * Para preservar el detalle por personaje sin alterar las tablas de la BD fijadas por la consigna,
 * se almacena el desglose de reparto de forma estructurada en la misión.
 */

const MAX_INT = 2147483647; // máximo de una columna INTEGER de PostgreSQL
const amount = z.number().int().min(0).max(MAX_INT);

const sinRepetidos = (ids: number[]) => new Set(ids).size === ids.length;

export const sessionSchema = z.object({
  idPartida: idSchema,
  numSesion: idSchema,
  duracionSesion: amount,
}).strict();

export const missionSchema = z.object({
  idPartida: idSchema,
  numSesion: idSchema,
  numMision: idSchema.optional(),
  descripcion: z.string().trim().min(1).max(5000),
  dineroTotal: amount,
  xpTotal: amount,
  asistenciaGrupoGrande: amount.default(0),
}).strict();

export const inventorySchema = z.object({
  idPersonaje: idSchema,
  numInventario: idSchema,
  cantidadEspacio: idSchema.max(1000),
}).strict();

export const participationSchema = z.object({
  idPersonajes: z.array(idSchema).min(1).max(1000).refine(sinRepetidos, 'Hay personajes repetidos'),
}).strict();

const rewardItemSchema = z.object({ idPersonaje: idSchema, dinero: amount, xp: amount }).strict();
export const rewardSchema = z.object({
  recompensas: z.array(rewardItemSchema).min(1).max(1000).refine(
    (rewards) => sinRepetidos(rewards.map((reward) => reward.idPersonaje)),
    'Hay personajes repetidos',
  ),
}).strict();

export const saleSchema = z.object({ idPersonaje: idSchema, idTienda: idSchema, precio: amount.optional() }).strict();

const lock = { lockMode: LockMode.PESSIMISTIC_WRITE } as const;
// PostgreSQL no admite FOR UPDATE sobre el lado opcional de un LEFT JOIN: con relaciones opcionales
// (Objeto.inventario / Objeto.tienda) hay que cargarlas en consultas aparte. El bloqueo queda en la fila raíz.
const sinJoinOpcional = { strategy: 'select-in' } as const;

const conflict = (condition: boolean, message: string) => {
  if (condition) throw new HttpError(409, message);
};

export const sessionDTO = (session: Sesion) => ({
  idPartida: session.partida.idPartida,
  numSesion: session.numSesion,
  duracionSesion: session.duracionSesion,
  cantJugadores: session.cantJugadores,
  estadoSesion: session.estadoSesion,
});

const REWARDS_MARKER_REGEX = /\n<!--RECOMPENSAS:(.*?)-->$/s;
export const missionDTO = (mission: Mision) => {
  const match = typeof mission.descripcion === 'string' ? mission.descripcion.match(REWARDS_MARKER_REGEX) : null;
  let recompensas: { idPersonaje: number; dinero: number; xp: number }[] | undefined;
  if (match) {
    try {
      recompensas = JSON.parse(match[1]);
    } catch {
      /* ignore */
    }
  }
  const descripcion = match ? mission.descripcion.replace(REWARDS_MARKER_REGEX, '') : mission.descripcion;
  return {
    idPartida: mission.sesion.partida.idPartida,
    numSesion: mission.sesion.numSesion,
    numMision: mission.numMision,
    descripcion,
    dineroTotal: mission.dineroTotal,
    xpTotal: mission.xpTotal,
    dineroOtorgadoAJugadores: mission.dineroOtorgadoAJugadores,
    xpOtorgadoJugadores: mission.xpOtorgadoJugadores,
    asistenciaGrupoGrande: mission.asistenciaGrupoGrande,
    estado: mission.estado,
    ...(recompensas ? { recompensas } : {}),
  };
};

export const inventoryDTO = (inventory: Inventario) => ({
  idPersonaje: inventory.personaje.idPersonaje,
  numInventario: inventory.numInventario,
  cantidadEspacio: inventory.cantidadEspacio,
});

export class JuegoService {
  constructor(private em: EntityManager) {}

  async saveSession(user: number, body: unknown, update = false) {
    const data = sessionSchema.parse(body);
    return this.em.transactional(async (tx) => {
      const partida = await hostedGame(tx, data.idPartida, user);
      await tx.lock(partida, LockMode.PESSIMISTIC_WRITE);
      conflict(!partida.estado, 'La partida está finalizada');

      let sesion = await tx.findOne(Sesion, { partida, numSesion: data.numSesion }, lock);
      if (update && !sesion) throw new HttpError(404, 'Sesión no encontrada');
      conflict(!update && !!sesion, 'Ese número de sesión ya existe');
      conflict(!!sesion && sesion.estadoSesion !== 0, 'Solo se pueden editar sesiones planificadas');

      sesion ??= tx.create(Sesion, {
        partida,
        numSesion: data.numSesion,
        duracionSesion: data.duracionSesion,
        estadoSesion: 0,
        cantJugadores: 0,
      });
      sesion.duracionSesion = data.duracionSesion;
      await tx.flush();
      return sessionDTO(sesion);
    });
  }

  private async session(tx: EntityManager, game: number, number: number) {
    const session = await tx.findOne(
      Sesion,
      { partida: { idPartida: game }, numSesion: number },
      { ...lock, populate: ['partida.anfitrion.usuario'] },
    );
    if (!session) throw new HttpError(404, 'Sesión no encontrada');
    return session;
  }

  async play(user: number, game: number, number: number, body: unknown) {
    const data = participationSchema.parse(body);
    return this.em.transactional(async (tx) => {
      const partida = await hostedGame(tx, game, user);
      await tx.lock(partida, LockMode.PESSIMISTIC_WRITE);
      const sesion = await this.session(tx, game, number);
      conflict(!partida.estado || sesion.estadoSesion !== 0, 'La partida debe estar activa y la sesión planificada');

      const sesionEnCurso = await tx.findOne(Sesion, { partida, estadoSesion: 1 });
      conflict(!!sesionEnCurso, 'Ya hay otra sesión en curso en esta partida');
      conflict(data.idPersonajes.length > partida.limiteJugadores, 'Se supera el límite de jugadores');

      const characters = await tx.find(
        Personaje,
        { idPersonaje: { $in: data.idPersonajes }, partida },
        { ...lock, populate: ['jugador.usuario'], orderBy: { idPersonaje: 'asc' } },
      );
      conflict(characters.length !== data.idPersonajes.length, 'Todos los personajes deben pertenecer a esta partida');
      const playerIds = new Set(characters.map((character) => character.jugador.usuario.idUsuario));
      conflict(playerIds.size !== characters.length, 'Un jugador no puede participar con dos personajes');

      for (const personaje of characters) {
        tx.create(PersonajeSesion, { personaje, sesion, dioKarma: false });
      }
      sesion.cantJugadores = characters.length;
      sesion.estadoSesion = 1;
      await tx.flush();
      return sessionDTO(sesion);
    });
  }

  async finish(user: number, game: number, number: number) {
    return this.em.transactional(async (tx) => {
      await hostedGame(tx, game, user);
      const session = await this.session(tx, game, number);
      conflict(session.estadoSesion !== 1, 'La sesión no está en curso');

      const pendingMissions = await tx.count(Mision, { sesion: session, estado: false });
      conflict(pendingMissions > 0, 'Completá o eliminá las misiones pendientes antes de finalizar');

      session.estadoSesion = 2;
      await tx.flush();
      return sessionDTO(session);
    });
  }

  async deleteSession(user: number, game: number, number: number) {
    await this.em.transactional(async (tx) => {
      await hostedGame(tx, game, user);
      const session = await this.session(tx, game, number);
      conflict(session.estadoSesion !== 0, 'No se puede borrar el historial de una sesión iniciada');

      const sessionMissions = await tx.count(Mision, { sesion: session });
      conflict(sessionMissions > 0, 'Eliminá primero las misiones de esta sesión');
      await tx.removeAndFlush(session);
    });
  }

  async saveMission(user: number, body: unknown, update = false) {
    const data = missionSchema.parse(body);
    return this.em.transactional(async (tx) => {
      await hostedGame(tx, data.idPartida, user);
      const sesion = await this.session(tx, data.idPartida, data.numSesion);
      conflict(sesion.estadoSesion === 2, 'La sesión está finalizada');

      let numMision = data.numMision;
      if (numMision === undefined) {
        if (update) throw new HttpError(400, 'ID inválido');
        // Solo hace falta la misión con el número más alto: la base ordena y devuelve una fila
        // (antes se traían todas las misiones de la sesión para calcular el máximo en memoria).
        const lastMission = await tx.findOne(Mision, { sesion }, { orderBy: { numMision: 'desc' } });
        numMision = (lastMission?.numMision ?? 0) + 1;
      }

      let mission = await tx.findOne(Mision, { sesion, numMision }, lock);
      if (update && !mission) throw new HttpError(404, 'Misión no encontrada');
      conflict(!update && !!mission, 'Ese número de misión ya existe');
      conflict(mission?.estado === true, 'Una misión completada no se puede modificar');

      const fields = {
        descripcion: data.descripcion,
        dineroTotal: data.dineroTotal,
        xpTotal: data.xpTotal,
        asistenciaGrupoGrande: data.asistenciaGrupoGrande,
      };
      mission ??= tx.create(Mision, {
        sesion,
        numMision,
        ...fields,
        estado: false,
        dineroOtorgadoAJugadores: 0,
        xpOtorgadoJugadores: 0,
      });
      Object.assign(mission, fields);
      await tx.flush();
      return missionDTO(mission);
    });
  }

  async completeMission(user: number, game: number, number: number, missionNumber: number, body: unknown) {
    const data = rewardSchema.parse(body);
    return this.em.transactional(async (tx) => {
      await hostedGame(tx, game, user);
      const sesion = await this.session(tx, game, number);
      const mission = await tx.findOne(Mision, { sesion, numMision: missionNumber }, lock);
      if (!mission) throw new HttpError(404, 'Misión no encontrada');
      conflict(sesion.estadoSesion !== 1 || mission.estado, 'La sesión debe estar en curso y la misión pendiente');

      const attendees = await tx.find(PersonajeSesion, { sesion });
      const attendeeIds = new Set(attendees.map((attendance) => attendance.personaje.idPersonaje));
      conflict(
        data.recompensas.some((reward) => !attendeeIds.has(reward.idPersonaje)),
        'Solo los participantes de la sesión pueden recibir recompensas',
      );

      const money = data.recompensas.reduce((total, reward) => total + reward.dinero, 0);
      const xp = data.recompensas.reduce((total, reward) => total + reward.xp, 0);
      conflict(
        money !== mission.dineroTotal || xp !== mission.xpTotal,
        'El reparto debe coincidir exactamente con el dinero y XP de la misión',
      );

      // Una sola consulta trae y bloquea a todos los personajes premiados (antes: una consulta por personaje).
      // Se bloquean en orden ascendente de id, igual que en play(), para que dos transacciones no se crucen.
      const sortedRewards = [...data.recompensas].sort((a, b) => a.idPersonaje - b.idPersonaje);
      const characters = await tx.find(
        Personaje,
        { idPersonaje: { $in: sortedRewards.map((reward) => reward.idPersonaje) } },
        { ...lock, orderBy: { idPersonaje: 'asc' } },
      );
      const charactersById = new Map(characters.map((character) => [character.idPersonaje, character]));

      for (const reward of sortedRewards) {
        const character = charactersById.get(reward.idPersonaje);
        if (!character) throw NotFoundError.findOneFailed('Personaje', { idPersonaje: reward.idPersonaje });
        conflict(
          character.dinero + reward.dinero > MAX_INT || character.xp + reward.xp > MAX_INT,
          'La recompensa excede el límite de almacenamiento',
        );
        character.dinero += reward.dinero;
        character.xp += reward.xp;
      }

      const cleanDescription = mission.descripcion.replace(REWARDS_MARKER_REGEX, '');
      mission.descripcion = `${cleanDescription}\n<!--RECOMPENSAS:${JSON.stringify(sortedRewards)}-->`;
      mission.estado = true;
      mission.dineroOtorgadoAJugadores = money;
      mission.xpOtorgadoJugadores = xp;
      await tx.flush();
      return missionDTO(mission);
    });
  }

  async deleteMission(user: number, game: number, number: number, missionNumber: number) {
    await this.em.transactional(async (tx) => {
      await hostedGame(tx, game, user);
      const session = await this.session(tx, game, number);
      const mission = await tx.findOne(Mision, { sesion: session, numMision: missionNumber }, lock);
      if (!mission) throw new HttpError(404, 'Misión no encontrada');
      conflict(
        mission.estado || session.estadoSesion === 2,
        'No se puede borrar una misión completada ni una sesión finalizada',
      );
      await tx.removeAndFlush(mission);
    });
  }

  async rate(user: number, game: number, number: number, body: unknown) {
    const { valor } = z.object({ valor: z.union([z.literal(-1), z.literal(1)]) }).strict().parse(body);
    return this.em.transactional(async (tx) => {
      const sesion = await this.session(tx, game, number);
      const hostUserId = sesion.partida.anfitrion.usuario.idUsuario;
      conflict(sesion.estadoSesion !== 2, 'La sesión debe estar finalizada');
      conflict(hostUserId === user, 'No podés calificarte a vos mismo');

      // El filtro por usuario va en el WHERE: solo se traen y bloquean las asistencias de quien califica
      // (antes se traían y bloqueaban las de toda la sesión para filtrarlas en memoria).
      const attendance = await tx.find(
        PersonajeSesion,
        { sesion, personaje: { jugador: { usuario: { idUsuario: user } } } },
        { ...lock, populate: ['personaje.jugador.usuario'] },
      );
      if (!attendance.length) throw new HttpError(403, 'Solo pueden calificar los jugadores que participaron');
      conflict(attendance.some((record) => record.dioKarma), 'Ya calificaste esta sesión');

      const host = await tx.findOneOrFail(Anfitrion, { usuario: { idUsuario: hostUserId } }, lock);
      host.karma += valor;
      for (const record of attendance) {
        record.dioKarma = true;
      }
      await tx.flush();
      return { karma: host.karma };
    });
  }

  async saveInventory(user: number, body: unknown, update = false) {
    const data = inventorySchema.parse(body);
    return this.em.transactional(async (tx) => {
      const personaje = await ownedCharacter(tx, data.idPersonaje, user);
      await tx.lock(personaje, LockMode.PESSIMISTIC_WRITE);

      let inventory = await tx.findOne(Inventario, { personaje, numInventario: data.numInventario }, lock);
      if (update && !inventory) throw new HttpError(404, 'Inventario no encontrado');
      conflict(!update && !!inventory, 'Ese inventario ya existe');
      if (inventory) {
        const objectsOutOfRange = await tx.count(Objeto, {
          inventario: inventory,
          posicion: { $gte: data.cantidadEspacio },
        });
        conflict(objectsOutOfRange > 0, 'Mové los objetos antes de reducir la capacidad');
      }

      inventory ??= tx.create(Inventario, {
        personaje,
        numInventario: data.numInventario,
        cantidadEspacio: data.cantidadEspacio,
      });
      inventory.cantidadEspacio = data.cantidadEspacio;
      await tx.flush();
      return inventoryDTO(inventory);
    });
  }

  async deleteInventory(user: number, characterId: number, number: number) {
    await this.em.transactional(async (tx) => {
      const character = await ownedCharacter(tx, characterId, user);
      await tx.lock(character, LockMode.PESSIMISTIC_WRITE);

      const inventory = await tx.findOne(Inventario, { personaje: character, numInventario: number }, lock);
      if (!inventory) throw new HttpError(404, 'Inventario no encontrado');

      const storedObjects = await tx.count(Objeto, { inventario: inventory });
      conflict(storedObjects > 0, 'El inventario debe estar vacío');
      await tx.removeAndFlush(inventory);
    });
  }

  async moveObject(user: number, characterId: number, number: number, body: unknown) {
    const data = z.object({ idObjeto: idSchema, posicion: amount }).strict().parse(body);
    return this.em.transactional(async (tx) => {
      const object = await tx.findOne(
        Objeto,
        { idObjeto: data.idObjeto },
        { ...lock, ...sinJoinOpcional, populate: ['inventario.personaje'] },
      );
      if (!object) throw new HttpError(404, 'Objeto no encontrado');

      const character = await ownedCharacter(tx, characterId, user);
      await tx.lock(character, LockMode.PESSIMISTIC_WRITE);
      if (object.inventario?.personaje.idPersonaje !== characterId) {
        throw new HttpError(403, 'El objeto no pertenece al personaje');
      }

      const inventory = await tx.findOne(Inventario, { personaje: character, numInventario: number }, lock);
      if (!inventory) throw new HttpError(404, 'Inventario no encontrado');
      conflict(data.posicion >= inventory.cantidadEspacio, 'La posición está fuera del inventario');

      const objectInPosition = await tx.findOne(Objeto, {
        inventario: inventory,
        posicion: data.posicion,
        idObjeto: { $ne: object.idObjeto },
      });
      conflict(!!objectInPosition, 'La posición está ocupada');

      object.inventario = inventory;
      object.posicion = data.posicion;
      await tx.flush();
      return { idObjeto: object.idObjeto, ...inventoryDTO(inventory), posicion: object.posicion };
    });
  }

  async sell(user: number, objectId: number, body: unknown) {
    const data = saleSchema.parse(body);
    return this.em.transactional(async (tx) => {
      const object = await tx.findOne(
        Objeto,
        { idObjeto: objectId },
        { ...lock, ...sinJoinOpcional, populate: ['inventario.personaje'] },
      );
      if (!object) throw new HttpError(404, 'Objeto no encontrado');

      const character = await ownedCharacter(tx, data.idPersonaje, user);
      await tx.lock(character, LockMode.PESSIMISTIC_WRITE);
      conflict(
        object.inventario?.personaje.idPersonaje !== character.idPersonaje || !!object.tienda,
        'El objeto no está en tu inventario',
      );

      const tienda = await tx.findOne(Tienda, { idTienda: data.idTienda }, { populate: ['clase'] });
      if (!tienda) throw new HttpError(404, 'Tienda no encontrada');
      conflict(
        !!tienda.clase && !!character.clase && tienda.clase.idClase !== character.clase.idClase,
        'No podés vender a una tienda de otra clase',
      );

      const rango = saleRange(object.valor);
      const precioVenta = data.precio !== undefined ? data.precio : object.valor;
      conflict(
        precioVenta < rango.minimo || precioVenta > rango.maximo,
        `El precio debe estar entre ${rango.minimo} y ${rango.maximo} (70–100 % del valor)`,
      );
      conflict(character.dinero + precioVenta > MAX_INT, 'El saldo excedería el límite permitido');

      character.dinero += precioVenta;
      if (object.esUnico) {
        object.inventario = null;
        object.tienda = tienda;
        object.posicion = 0;
      } else {
        tx.remove(object);
      }
      await tx.flush();
      return {
        idObjeto: object.idObjeto,
        idPersonaje: character.idPersonaje,
        dineroRestante: character.dinero,
        precio: precioVenta,
      };
    });
  }

  async getSessions() {
    const sessions = await this.em.find(Sesion, {}, { populate: ['partida'] });
    return sessions.map(sessionDTO);
  }

  async getSessionDetail(gameId: number, sessionNum: number) {
    const session = await this.em.findOne(
      Sesion,
      { partida: { idPartida: gameId }, numSesion: sessionNum },
      { populate: ['partida'] },
    );
    if (!session) throw new HttpError(404, 'Sesión no encontrada');
    const participants = await this.em.find(PersonajeSesion, { sesion: session }, { populate: ['personaje'] });
    return {
      ...sessionDTO(session),
      participantes: participants.map((participant) => ({
        idPersonaje: participant.personaje.idPersonaje,
        nombre: participant.personaje.nombreFicticio,
        dioKarma: participant.dioKarma,
      })),
    };
  }

  async getMissions() {
    const missions = await this.em.find(Mision, {}, { populate: ['sesion.partida'] });
    return missions.map(missionDTO);
  }

  async getMissionDetail(gameId: number, sessionNum: number, missionNum: number) {
    const mission = await this.em.findOne(
      Mision,
      {
        sesion: { partida: { idPartida: gameId }, numSesion: sessionNum },
        numMision: missionNum,
      },
      { populate: ['sesion.partida'] },
    );
    if (!mission) throw new HttpError(404, 'Misión no encontrada');
    return missionDTO(mission);
  }

  async getInventories(userId: number) {
    const jugador = await this.em.findOne(Player, { usuario: { idUsuario: userId } });
    if (!jugador) return [];
    const personajes = await this.em.find(Personaje, { jugador });
    if (!personajes.length) return [];
    const inventories = await this.em.find(
      Inventario,
      { personaje: { $in: personajes } },
      { populate: ['personaje'] },
    );
    return inventories.map(inventoryDTO);
  }

  async getInventoryDetail(userId: number, characterId: number, inventoryNum: number) {
    const character = await ownedCharacter(this.em, characterId, userId);
    const inventory = await this.em.findOne(Inventario, { personaje: character, numInventario: inventoryNum });
    if (!inventory) throw new HttpError(404, 'Inventario no encontrado');
    const objetos = await this.em.find(Objeto, { inventario: inventory });
    return {
      ...inventoryDTO(inventory),
      objetos: objetos.map((objeto) => ({
        idObjeto: objeto.idObjeto,
        nombre: objeto.nombre,
        posicion: objeto.posicion,
        valor: objeto.valor,
        ...saleRange(objeto.valor),
      })),
    };
  }

  async getSuggestedItems(userId: number, characterId: number) {
    const character = await ownedCharacter(this.em, characterId, userId);
    return new ItemService(this.em).getSuggestedItems(character.clase.idClase);
  }
}

export { JuegoService as GameService };
