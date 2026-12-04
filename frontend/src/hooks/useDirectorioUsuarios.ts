import { useMemo } from 'react';
import type { Anfitrion, Jugador, Usuario } from '../interfaces';
import { api } from '../services/api';
import { useCarga } from './useCarga';
import type { RolUsuario } from '../utils/userRoles';

export type { RolUsuario };

interface Directorio {
  usuarios: Usuario[];
  jugadores: Jugador[];
  anfitriones: Anfitrion[];
}

async function cargarDirectorio(): Promise<Directorio> {
  const [usuarios, jugadores, anfitriones] = await Promise.all([
    api<Usuario[]>('/usuarios'),
    api<Jugador[]>('/jugadores'),
    api<Anfitrion[]>('/anfitriones'),
  ]);
  return { usuarios, jugadores, anfitriones };
}

const VACIO: Directorio = { usuarios: [], jugadores: [], anfitriones: [] };

/**
 * Directorio completo de usuarios con sus perfiles. Solo lo piden las vistas
 * que lo muestran (Dashboard); no vive en el contexto global.
 */
export function useDirectorioUsuarios() {
  const { datos, cargando, error, recargar } = useCarga(cargarDirectorio);
  const { usuarios, jugadores, anfitriones } = datos ?? VACIO;

  const rolDe = useMemo(() => {
    const idsAnfitriones = new Set(anfitriones.map((a) => a.idUsuario));
    const idsJugadores = new Set(jugadores.map((j) => j.idUsuario));
    return (id: number): RolUsuario =>
      idsAnfitriones.has(id) ? 'anfitrion' : idsJugadores.has(id) ? 'jugador' : 'usuario';
  }, [anfitriones, jugadores]);

  return { usuarios, jugadores, anfitriones, rolDe, cargando, error, recargar };
}
