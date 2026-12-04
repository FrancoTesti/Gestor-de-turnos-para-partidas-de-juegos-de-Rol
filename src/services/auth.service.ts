import { EntityManager, UniqueConstraintViolationException } from '@mikro-orm/core';
import { Usuario } from '../entities/User.entity';
import { Jugador } from '../entities/Player.entity';
import { Anfitrion } from '../entities/Host.entity';
import { emitirToken, type Account, type Identity } from '../security/auth';
import { HttpError } from '../security/authorization';
import { hashPassword, verifyPassword } from '../security/password';

const nicknameEnUso = 'Ese nickname ya está en uso. Elegí otro para poder iniciar sesión.';

export interface RegisterData {
  nombreUsuario: string;
  nickname: string;
  contrasena: string;
  imagen?: string;
  tipo: 'jugador' | 'anfitrion';
}

export const publicUser = (usuario: Usuario) => ({
  idUsuario: usuario.idUsuario,
  nombreUsuario: usuario.nombreUsuario,
  nickname: usuario.nickname,
  imagen: usuario.imagen,
  ...(usuario.tituloDonador ? { tituloDonador: usuario.tituloDonador } : {}),
});

// Cuenta + roles en una sola consulta. Usuario no tiene el lado inverso de Anfitrion/Jugador
// (la relación 1:1 es propiedad de esas tablas), así que los LEFT JOIN se escriben a mano.
const accountQuery = `
  select u."contrasena",
         a."idUsuario" is not null as "anfitrion",
         j."idUsuario" is not null as "jugador"
  from "usuarios" u
  left join "anfitriones" a on a."idUsuario" = u."idUsuario"
  left join "jugadores" j on j."idUsuario" = u."idUsuario"
  where u."idUsuario" = ?`;

type AccountRow = { contrasena: string; anfitrion: boolean; jugador: boolean };

export class AuthService {
  constructor(private em: EntityManager) {}

  /** La contraseña hasheada y los roles del usuario, o null si ya no existe. */
  async findAccount(idUsuario: number): Promise<Account | null> {
    const [row] = await this.em.getConnection().execute<AccountRow[]>(accountQuery, [idUsuario]);
    if (!row) return null;
    return {
      contrasena: row.contrasena,
      identity: { idUsuario, anfitrion: !!row.anfitrion, jugador: !!row.jugador },
    };
  }

  /** Crea el usuario y su perfil (jugador o anfitrión) en una misma transacción. */
  async register(data: RegisterData) {
    if (await this.em.findOne(Usuario, { nickname: data.nickname })) {
      throw new HttpError(409, nicknameEnUso);
    }

    try {
      return await this.em.transactional(async (tx) => {
        const usuario = tx.create(Usuario, {
          nombreUsuario: data.nombreUsuario,
          nickname: data.nickname,
          imagen: data.imagen ?? '',
          contrasena: await hashPassword(data.contrasena),
        });
        if (data.tipo === 'jugador') {
          tx.create(Jugador, { usuario, estado: true });
        } else {
          tx.create(Anfitrion, { usuario, cantPartidasActuales: 0, karma: 0 });
        }
        await tx.flush();
        return publicUser(usuario);
      });
    } catch (error) {
      // Dos registros simultáneos con el mismo nickname: gana el primero, el otro choca con el UNIQUE.
      if (error instanceof UniqueConstraintViolationException) {
        throw new HttpError(409, nicknameEnUso);
      }
      throw error;
    }
  }

  /** Verifica las credenciales y devuelve el token de sesión junto con el usuario y sus roles. */
  async login(nickname: string, contrasena: string) {
    const usuario = await this.em.findOne(Usuario, { nickname });
    // Si el usuario no existe se verifica igual contra un hash ficticio: mismo tiempo de respuesta.
    const valid = await verifyPassword(
      contrasena,
      usuario?.contrasena ?? `s$${'0'.repeat(32)}$${'0'.repeat(64)}`,
    );
    if (!usuario || !valid) throw new HttpError(401, 'Usuario o contraseña incorrecta');

    const account = await this.findAccount(usuario.idUsuario);
    const roles: Identity = account?.identity ?? {
      idUsuario: usuario.idUsuario,
      anfitrion: false,
      jugador: false,
    };
    return {
      token: emitirToken(usuario.idUsuario, usuario.nickname, usuario.contrasena),
      usuario: publicUser(usuario),
      roles,
    };
  }

  async me(idUsuario: number) {
    return publicUser(await this.em.findOneOrFail(Usuario, { idUsuario }));
  }
}
