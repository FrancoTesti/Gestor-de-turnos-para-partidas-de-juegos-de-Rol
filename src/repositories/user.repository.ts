/* 
Chicos, arme la carpeta repositories con el archivo usuario.repository.ts para cumplir al 100% con la 
presentación de Arquitecturas de la facu. El profe pide que el Service no hable directamente con
la base de datos (MikroORM), sino que se dedique solo a la lógica de negocio. Con este repo nuevo, 
separamos las responsabilidades perfecto (onda Clean Architecture): el Controller ataja el HTTP, el 
service maneja las reglas y el Repository es el único que sabe cómo guardar los datos.
*/
import { EntityManager } from '@mikro-orm/core';
/* nota: el entitymanager es el gestor central de MikroORM que
controla todas las operaciones con la base de datos (crear, leer, actualizar, borrar).
Lo inyectamos en el constructor para poder usarlo */

import { Usuario } from '../entities/User.entity';
import { Jugador } from '../entities/Player.entity';
import { Anfitrion } from '../entities/Host.entity';
import type { CrearUsuarioDTO } from '../types/user.dto';
/* capa repository: Separa la base de datos del resto de la aplicacion
Solo este archivo sabe que estamos usando MikroORM (Arquitectura Limpia) */
export class UsuarioRepository {
  private em: EntityManager;
  constructor(em: EntityManager) {
    this.em = em; // guardamos la conexión a la BD
  }
  // trae todos los usuarios ordenados por prioridad de rol (Anfitrión -> Jugador -> Usuario) y luego por ID ascendente
  async findAll(): Promise<Usuario[]> {
    const [usuarios, anfitriones, jugadores] = await Promise.all([
      this.em.find(Usuario, {}, { orderBy: { idUsuario: 'ASC' } }),
      this.em.find(Anfitrion, {}, { fields: ['usuario'] }),
      this.em.find(Jugador, {}, { fields: ['usuario'] }),
    ]);

    const idsAnfitriones = new Set(anfitriones.map((anfitrion) => anfitrion.usuario.idUsuario));
    const idsJugadores = new Set(jugadores.map((jugador) => jugador.usuario.idUsuario));
    const prioridadRol = (idUsuario: number): number =>
      idsAnfitriones.has(idUsuario) ? 1 : idsJugadores.has(idUsuario) ? 2 : 3;

    return [...usuarios].sort((primero, segundo) => {
      const diffRol = prioridadRol(primero.idUsuario) - prioridadRol(segundo.idUsuario);
      if (diffRol !== 0) return diffRol;
      return primero.idUsuario - segundo.idUsuario;
    });
  }
  // busca un usuario puntual usando su ID
  async findById(id: number): Promise<Usuario | null> {
    return this.em.findOne(Usuario, { idUsuario: id });
  }
  // busca si un nickname en particular ya existe en la tabla
  async findByNickname(nickname: string): Promise<Usuario | null> {
    return this.em.findOne(Usuario, { nickname });
  }
  // arma el objeto de usuario en memoria (todavía no lo guarda en la BD)
  create(datos: CrearUsuarioDTO): Usuario {
    return this.em.create(Usuario, datos);
  }
  // actualiza los datos de un usuario existente en memoria
  assign(usuario: Usuario, datos: Partial<Usuario>): void {
    this.em.assign(usuario, datos);
  }
  // impacta todos los cambios pendientes en la base de datos (Hace el INSERT/UPDATE real)
  async saveChanges(): Promise<void> {
    await this.em.flush();
  }
  // borra un usuario de la base de datos definitivamente
  async delete(usuario: Usuario): Promise<void> {
    await this.em.transactional(async (tx) => {
      // Las dos búsquedas van una detrás de la otra a propósito: dentro de una transacción hay una sola
      // conexión y el driver de PostgreSQL no admite consultas simultáneas sobre ella (Promise.all).
      // Los roles se borran con tx.remove (no con un DELETE directo) para que MikroORM los quite de su
      // caché: si quedaran cargados, al hacer flush volvería a insertar el usuario al que apuntan.
      const jugadores = await tx.find(Jugador, { usuario });
      const anfitriones = await tx.find(Anfitrion, { usuario });
      tx.remove([...jugadores, ...anfitriones]);
      tx.remove(usuario);
      await tx.flush();
    });
  }
}

export { UsuarioRepository as UserRepository };
