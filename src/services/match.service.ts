import { EntityManager, LockMode } from '@mikro-orm/core';
import { Sesion } from '../entities/Session.entity';
import { Partida } from '../entities/Match.entity';
import { Anfitrion } from '../entities/Host.entity';
import { Personaje } from '../entities/Character.entity';
import { Tienda } from '../entities/Shop.entity';
import { Mision } from '../entities/Mission.entity';
import { PersonajeSesion } from '../entities/CharacterSession.entity';
import { Inventario } from '../entities/Inventory.entity';
import { Objeto } from '../entities/Item.entity';
import { ErrorValidacion as ErrorValidacionPartida } from '../shared/validate';
import { hashPassword } from '../security/password';
import type {
  ActualizarPartidaDTO,
  CrearPartidaDTO,
  EstadoPartida,
  PartidaPublicaDTO,
} from '../types/match.dto';

// error personalizado: el Anfitrion que se quiere asignar no existe
export class AnfitrionNoEncontradoError extends Error {
  constructor(id: number) {
    super(`No existe ningún anfitrión con id ${id}`);
    this.name = 'AnfitrionNoEncontradoError';
  }
}
export const HostNotFoundError = AnfitrionNoEncontradoError;
export type HostNotFoundError = AnfitrionNoEncontradoError;

export class PartidaService {
  private em: EntityManager;

  constructor(em: EntityManager) {
    this.em = em;
  }

  // trae TODAS las partidas con los datos del anfitrion
  async getAll(): Promise<PartidaPublicaDTO[]> {
    // populate anida la carga: primero carga Anfitrion, luego el Usuario del Anfitrion
    const partidas = await this.em.find(
      Partida,
      {},
      { populate: ['anfitrion', 'anfitrion.usuario'] },
    );
    return partidas.map((partida) => this.toPublicMatch(partida));
  }

  // trae solo las partidas ACTIVAS (para el listado requerido por el plan)
  async getActive(): Promise<PartidaPublicaDTO[]> {
    // estado: true en la BD significa 'activa' en el DTO
    const partidas = await this.em.find(
      Partida,
      { estado: true },
      { populate: ['anfitrion', 'anfitrion.usuario'] },
    );
    return partidas.map((partida) => this.toPublicMatch(partida));
  }

  // busca una partida por su id
  async getById(id: number): Promise<PartidaPublicaDTO | null> {
    const partida = await this.em.findOne(
      Partida,
      { idPartida: id },
      { populate: ['anfitrion', 'anfitrion.usuario'] },
    );
    return partida ? this.toPublicMatch(partida) : null;
  }

  // crea una partida nueva aplicando todas las reglas de negocio
  async createMatch(data: CrearPartidaDTO): Promise<PartidaPublicaDTO> {
    // regla 1: el Anfitrion debe existir antes de crear la partida
    const anfitrion = await this.em.findOne(
      Anfitrion,
      { usuario: { idUsuario: data.idUsuarioAnfitrion } },
      { populate: ['usuario'] },
    );
    if (!anfitrion) {
      throw new AnfitrionNoEncontradoError(data.idUsuarioAnfitrion);
    }

    /* Conversión DTO -> entidad:
     - 'activa' -> true  |  'finalizada' -> false
     - esPrivada con contrasena -> contrasena como string  |  publica -> string vacio ""*/
    // await antes de una Promesa para esperar que la tarea termine y obtener su resultado real.
    const contrasena = data.esPrivada ? await hashPassword(data.contrasena!) : ''; // '' = pública
    const partida = this.em.create(
      Partida,
      {
        nombre: data.nombre,
        estado: data.estado === 'activa', // conversión string -> boolean
        limiteJugadores: data.limiteJugadores,
        contrasena,
        anfitrion,
      },
      { partial: true }, // idPartida es autoincremental: lo completa la base de datos al hacer el INSERT
    );

    await this.em.flush();
    return this.toPublicMatch(partida);
  }

  // actualiza los campos que lleguen en el body
  async updateMatch(id: number, data: ActualizarPartidaDTO): Promise<PartidaPublicaDTO | null> {
    return this.em.transactional((tx) => new PartidaService(tx).updateInTransaction(id, data));
  }

  private async updateInTransaction(
    id: number,
    data: ActualizarPartidaDTO,
  ): Promise<PartidaPublicaDTO | null> {
    const partida = await this.em.findOne(
      Partida,
      { idPartida: id },
      { populate: ['anfitrion', 'anfitrion.usuario'], lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!partida) return null;
    if (data.estado === 'finalizada') {
      const sesionesEnCurso = await this.em.count(Sesion, { partida, estadoSesion: 1 });
      if (sesionesEnCurso > 0)
        throw new ErrorValidacionPartida('Finalizá primero la sesión en curso');
    }

    const privada = data.esPrivada ?? partida.contrasena !== '';
    const password = privada ? (data.contrasena ?? partida.contrasena) : '';
    if (privada && !password.trim()) {
      throw new ErrorValidacionPartida(
        'Para hacer privada una partida pública debés indicar una contraseña',
      );
    }
    if (data.esPrivada === false && data.contrasena) {
      throw new ErrorValidacionPartida('Una partida pública no debe tener contraseña');
    }
    if (data.esPrivada === undefined && !privada && data.contrasena) {
      throw new ErrorValidacionPartida('Indicá esPrivada para establecer una contraseña');
    }
    if (data.limiteJugadores !== undefined) {
      const personajesInscritos = await this.em.count(Personaje, { partida });
      if (data.limiteJugadores < personajesInscritos) {
        throw new ErrorValidacionPartida(
          'El límite no puede ser menor que los personajes inscritos',
        );
      }
    }

    // actualizamos solo los campos que llegaron
    if (data.nombre !== undefined) partida.nombre = data.nombre;
    if (data.limiteJugadores !== undefined) partida.limiteJugadores = data.limiteJugadores;
    if (data.estado !== undefined) partida.estado = data.estado === 'activa';
    partida.contrasena =
      privada && data.contrasena !== undefined ? await hashPassword(data.contrasena) : password;

    await this.em.flush();
    return this.toPublicMatch(partida);
  }

  // elimina una partida y todas sus relaciones en cascada (transaccional)
  async deleteMatch(id: number): Promise<boolean> {
    return this.em.transactional(async (tx) => {
      const partida = await tx.findOne(Partida, { idPartida: id });
      if (!partida) return false;

      // 1. Desvincular tiendas asociadas a la partida
      const tiendas = await tx.find(Tienda, { partida });
      for (const tienda of tiendas) {
        tienda.partida = null;
      }

      // 2. Sesiones de la partida y sus hijas (misiones y asistencias) en batch (evita N+1)
      const sesiones = await tx.find(Sesion, { partida });
      if (sesiones.length > 0) {
        const misiones = await tx.find(Mision, { sesion: { $in: sesiones } });
        for (const mision of misiones) {
          tx.remove(mision);
        }
        const asistencias = await tx.find(PersonajeSesion, { sesion: { $in: sesiones } });
        for (const asistencia of asistencias) {
          tx.remove(asistencia);
        }
        for (const sesion of sesiones) {
          tx.remove(sesion);
        }
      }

      // 3. Personajes de la partida y sus inventarios / objetos en batch (evita N+1)
      const personajes = await tx.find(Personaje, { partida });
      if (personajes.length > 0) {
        // Asistencias restantes que pertenezcan a estos personajes
        const asistenciasDePersonajes = await tx.find(PersonajeSesion, {
          personaje: { $in: personajes },
        });
        for (const asistencia of asistenciasDePersonajes) {
          tx.remove(asistencia);
        }

        const inventarios = await tx.find(Inventario, { personaje: { $in: personajes } });
        if (inventarios.length > 0) {
          const objetosEnInventarios = await tx.find(Objeto, { inventario: { $in: inventarios } });
          for (const objeto of objetosEnInventarios) {
            objeto.inventario = null;
          }
          for (const inventario of inventarios) {
            tx.remove(inventario);
          }
        }
        for (const personaje of personajes) {
          tx.remove(personaje);
        }
      }

      // 4. Eliminar la partida
      tx.remove(partida);
      await tx.flush();
      return true;
    });
  }

  // convierte la entidad al DTO publico (sin exponer la contraseña)
  private toPublicMatch(partida: Partida): PartidaPublicaDTO {
    return {
      idPartida: partida.idPartida,
      nombre: partida.nombre,
      // conversion inversa: boolean -> string legible
      estado: partida.estado ? 'activa' : 'finalizada',
      limiteJugadores: partida.limiteJugadores,
      // una partida es privada si tiene contraseña no vaciaa
      esPrivada: partida.contrasena !== '',
      // NUNCA devuelvo la contraseña (igual que con la contraseña del usuario)
      idUsuarioAnfitrion: partida.anfitrion.usuario.idUsuario,
      nicknameAnfitrion: partida.anfitrion.usuario.nickname,
    };
  }
}

export { PartidaService as MatchService };
