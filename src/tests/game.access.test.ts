import type { EntityManager } from '@mikro-orm/core';
import { describe, expect, it } from 'vitest';
import { Personaje } from '../entities/Character.entity';
import { Mision } from '../entities/Mission.entity';
import { Sesion } from '../entities/Session.entity';
import { JuegoService } from '../services/game.service';

// Usuarios: 1 = anfitrión de la partida 10, 2 = jugador con personaje en la 10,
// 3 = jugador sin personajes en la 10 (tiene uno en la partida 20, de otro anfitrión).
const HOST = 1;
const MEMBER = 2;
const OUTSIDER = 3;

type GameFilter = {
  $or?: GameFilter[];
  anfitrion?: { usuario: { idUsuario: number } };
  idPartida?: number | { $in: number[] };
};

// Forma de los filtros que arma el servicio (lo justo para evaluarlos en memoria).
type Where = {
  jugador: { usuario: { idUsuario: number } };
  partida: GameFilter;
  sesion: { partida: GameFilter };
};

function crearServicio() {
  const game = (idPartida: number, host: number) => ({
    idPartida,
    anfitrion: { usuario: { idUsuario: host } },
  });
  const games = [game(10, HOST), game(20, 99)];
  const characters = [
    { idPersonaje: 1, partida: games[0], jugador: { usuario: { idUsuario: MEMBER } } },
    { idPersonaje: 2, partida: games[1], jugador: { usuario: { idUsuario: OUTSIDER } } },
  ];
  const sessions = games.map((partida) => ({
    partida,
    numSesion: 1,
    duracionSesion: 60,
    cantJugadores: 0,
    estadoSesion: 0,
  }));
  const missions = sessions.map((sesion) => ({ sesion, numMision: 1, descripcion: 'Misión' }));

  // Evalúa el filtro de partidas igual que lo haría el WHERE de la base.
  const matches = (filter: GameFilter, partida: (typeof games)[number]): boolean => {
    if (filter.$or) return filter.$or.some((option) => matches(option, partida));
    if (filter.anfitrion)
      return partida.anfitrion.usuario.idUsuario === filter.anfitrion.usuario.idUsuario;
    if (typeof filter.idPartida === 'number') return partida.idPartida === filter.idPartida;
    return !!filter.idPartida?.$in.includes(partida.idPartida);
  };
  const ofUser = (userId: number) => (character: (typeof characters)[number]) =>
    character.jugador.usuario.idUsuario === userId;

  const em = {
    async find(entity: unknown, where: Where) {
      if (entity === Personaje) return characters.filter(ofUser(where.jugador.usuario.idUsuario));
      if (entity === Sesion) return sessions.filter((s) => matches(where.partida, s.partida));
      if (entity === Mision)
        return missions.filter((m) => matches(where.sesion.partida, m.sesion.partida));
      return [];
    },
    async findOne(entity: unknown, where: Where) {
      if (entity === Sesion) return sessions.find((s) => matches(where.partida, s.partida)) ?? null;
      if (entity === Mision)
        return missions.find((m) => matches(where.sesion.partida, m.sesion.partida)) ?? null;
      return null;
    },
    async count(_entity: unknown, where: Where) {
      return characters
        .filter(ofUser(where.jugador.usuario.idUsuario))
        .filter((character) => character.partida === (where.partida as unknown)).length;
    },
  };
  return new JuegoService(em as unknown as EntityManager);
}

describe('JuegoService - acceso a sesiones y misiones', () => {
  const gamesOf = (rows: Array<{ idPartida: number }>) => rows.map((row) => row.idPartida);

  it('el anfitrión lista y ve las sesiones y misiones de su partida', async () => {
    const service = crearServicio();
    expect(gamesOf(await service.getSessions(HOST))).toEqual([10]);
    expect(gamesOf(await service.getMissions(HOST))).toEqual([10]);
    await expect(service.getSessionDetail(HOST, 10, 1)).resolves.toMatchObject({ idPartida: 10 });
    await expect(service.getMissionDetail(HOST, 10, 1, 1)).resolves.toMatchObject({
      idPartida: 10,
    });
  });

  it('un jugador con personaje en la partida lista y ve sus sesiones y misiones', async () => {
    const service = crearServicio();
    expect(gamesOf(await service.getSessions(MEMBER))).toEqual([10]);
    expect(gamesOf(await service.getMissions(MEMBER))).toEqual([10]);
    await expect(service.getSessionDetail(MEMBER, 10, 1)).resolves.toMatchObject({
      idPartida: 10,
    });
    await expect(service.getMissionDetail(MEMBER, 10, 1, 1)).resolves.toMatchObject({
      idPartida: 10,
    });
  });

  it('un jugador sin personaje en la partida no lista ni ve sus sesiones y misiones', async () => {
    const service = crearServicio();
    expect(gamesOf(await service.getSessions(OUTSIDER))).toEqual([20]);
    expect(gamesOf(await service.getMissions(OUTSIDER))).toEqual([20]);
    await expect(service.getSessionDetail(OUTSIDER, 10, 1)).rejects.toMatchObject({ status: 403 });
    await expect(service.getMissionDetail(OUTSIDER, 10, 1, 1)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('las sesiones y misiones inexistentes siguen respondiendo 404', async () => {
    const service = crearServicio();
    await expect(service.getSessionDetail(HOST, 999, 1)).rejects.toMatchObject({ status: 404 });
    await expect(service.getMissionDetail(HOST, 999, 1, 1)).rejects.toMatchObject({ status: 404 });
  });
});
