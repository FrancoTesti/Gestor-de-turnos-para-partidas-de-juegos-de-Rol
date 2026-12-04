import type { Usuario } from '../interfaces';

export type RolUsuario = 'anfitrion' | 'jugador' | 'usuario';
export type FiltroRolUsuario = 'todos' | RolUsuario;

export const PRIORIDAD_ROL: Record<RolUsuario, number> = {
  anfitrion: 1,
  jugador: 2,
  usuario: 3,
};

export const ETIQUETA_ROL: Record<RolUsuario, string> = {
  anfitrion: 'Anfitrión',
  jugador: 'Jugador',
  usuario: 'Usuario',
};

export const OPCIONES_FILTRO_ROL: ReadonlyArray<{ valor: FiltroRolUsuario; etiqueta: string }> = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'anfitrion', etiqueta: 'Anfitriones' },
  { valor: 'jugador', etiqueta: 'Jugadores' },
  { valor: 'usuario', etiqueta: 'Usuarios' },
];

/**
 * Ordena los usuarios por prioridad de rol (Anfitrión -> Jugador -> Usuario)
 * y, ante igual rol, por idUsuario ascendente. Opcionalmente filtra por rol.
 */
export function ordenarYFiltrarUsuarios(
  usuarios: Usuario[],
  rolDe: (idUsuario: number) => RolUsuario,
  filtroRol: FiltroRolUsuario = 'todos',
): Usuario[] {
  const filtrados =
    filtroRol === 'todos'
      ? usuarios
      : usuarios.filter((usuario) => rolDe(usuario.idUsuario) === filtroRol);

  return [...filtrados].sort((primero, segundo) => {
    const diffRol =
      PRIORIDAD_ROL[rolDe(primero.idUsuario)] - PRIORIDAD_ROL[rolDe(segundo.idUsuario)];
    if (diffRol !== 0) return diffRol;
    return primero.idUsuario - segundo.idUsuario;
  });
}
