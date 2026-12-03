// no sabe nada de Express (HTTP). Solo aplica reglas y habla con la BD.
import { EntityManager } from '@mikro-orm/core';
import { Anfitrion } from '../entities/Host.entity';
import { Usuario } from '../entities/User.entity';
import { Partida } from '../entities/Match.entity';
import type { AnfitrionPublicoDTO, CrearAnfitrionDTO } from '../types/host.dto';

// error  personalizado: el Usuario no existe en la BD
export class UsuarioNoEncontradoError extends Error {
  constructor(id: number) {
    super(`No existe ningún usuario con id ${id}`);
    this.name = 'UsuarioNoEncontradoError';
  }
}
export const UserNotFoundError = UsuarioNoEncontradoError;
export type UserNotFoundError = UsuarioNoEncontradoError;

// error personalizado: ese Usuario ya es Anfitrion
export class AnfitrionYaExisteError extends Error {
  constructor(id: number) {
    super(`El usuario ${id} ya está registrado como anfitrión`);
    this.name = 'AnfitrionYaExisteError';
  }
}
export const HostAlreadyExistsError = AnfitrionYaExisteError;
export type HostAlreadyExistsError = AnfitrionYaExisteError;

export class AnfitrionService {
  private em: EntityManager;

  constructor(em: EntityManager) {
    this.em = em;
  }

  // trae todos los anfitriones con los datos de su Usuario
  async getAll(): Promise<AnfitrionPublicoDTO[]> {
    const anfitriones = await this.em.find(Anfitrion, {}, { populate: ['usuario'] });
    const partidasActivasPorAnfitrion = await this.countActiveMatchesByHost(anfitriones);
    return anfitriones
      .filter((anfitrion) => !!anfitrion.usuario)
      .map((anfitrion) =>
        this.toPublicHost(
          anfitrion,
          partidasActivasPorAnfitrion.get(anfitrion.usuario.idUsuario) ?? 0,
        ),
      );
  }

  // busca un anfitrion por el idUsuario
  async getById(idUsuario: number): Promise<AnfitrionPublicoDTO | null> {
    const anfitrion = await this.em.findOne(
      Anfitrion,
      { usuario: { idUsuario } },
      { populate: ['usuario'] },
    );
    return anfitrion
      ? this.toPublicHost(anfitrion, await this.countActiveMatches(anfitrion))
      : null;
  }

  // registra a un Usuario existente como Anfitrion
  async createHost(data: CrearAnfitrionDTO): Promise<AnfitrionPublicoDTO> {
    // regla 1: el Usuario debe existir antes de registrarlo como Anfitrion
    const usuario = await this.em.findOne(Usuario, { idUsuario: data.idUsuario });
    if (!usuario) {
      throw new UsuarioNoEncontradoError(data.idUsuario);
    }

    // regla 2: no puede registrarse dos veces como Anfitrion
    const anfitrionExistente = await this.em.findOne(Anfitrion, {
      usuario: { idUsuario: data.idUsuario },
    });
    if (anfitrionExistente) {
      throw new AnfitrionYaExisteError(data.idUsuario);
    }

    const anfitrion = this.em.create(Anfitrion, {
      usuario,
      cantPartidasActuales: data.cantPartidasActuales,
      karma: data.karma,
    });

    await this.em.flush();
    return this.toPublicHost(anfitrion, await this.countActiveMatches(anfitrion));
  }

  // quita el rol de Anfitrion (no borra el Usuario!!!!!!!!!!!!)
  async deleteHost(idUsuario: number): Promise<boolean> {
    const anfitrion = await this.em.findOne(Anfitrion, { usuario: { idUsuario } });
    if (!anfitrion) return false;

    await this.em.removeAndFlush(anfitrion);
    return true;
  }

  // cuenta las partidas activas de un único anfitrión
  private countActiveMatches(anfitrion: Anfitrion): Promise<number> {
    return this.em.count(Partida, { anfitrion, estado: true });
  }

  // cuenta las partidas activas de todos los anfitriones con UNA sola consulta (evita el N+1 de contar por anfitrión)
  private async countActiveMatchesByHost(anfitriones: Anfitrion[]): Promise<Map<number, number>> {
    const partidasActivasPorAnfitrion = new Map<number, number>();
    if (anfitriones.length === 0) return partidasActivasPorAnfitrion;

    const partidasActivas = await this.em.find(
      Partida,
      { anfitrion: { $in: anfitriones }, estado: true },
      { fields: ['anfitrion'] }, // solo hace falta la clave foránea para agrupar
    );
    for (const partida of partidasActivas) {
      const idUsuarioAnfitrion = partida.anfitrion.usuario.idUsuario;
      const cantidadActual = partidasActivasPorAnfitrion.get(idUsuarioAnfitrion) ?? 0;
      partidasActivasPorAnfitrion.set(idUsuarioAnfitrion, cantidadActual + 1);
    }
    return partidasActivasPorAnfitrion;
  }

  // convierte la entidad al DTO público
  private toPublicHost(anfitrion: Anfitrion, cantPartidasActuales: number): AnfitrionPublicoDTO {
    return {
      idUsuario: anfitrion.usuario.idUsuario,
      cantPartidasActuales,
      karma: anfitrion.karma,
      nombreUsuario: anfitrion.usuario.nombreUsuario,
      nickname: anfitrion.usuario.nickname,
      imagen: anfitrion.usuario.imagen,
    };
  }
}

export { AnfitrionService as HostService };
