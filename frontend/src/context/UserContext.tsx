import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Usuario } from '../interfaces';
import { api, ApiError, SESSION_EXPIRED_EVENT } from '../services/api';

export interface RolesSesion {
  idUsuario: number;
  jugador: boolean;
  anfitrion: boolean;
}

interface Session {
  usuario: Usuario;
  roles: RolesSesion;
}

export type Rol = 'jugador' | 'anfitrion' | 'usuario';

// El contexto guarda únicamente la sesión: el usuario actual y sus roles.
// Los listados (usuarios, jugadores, anfitriones) los pide cada vista cuando los necesita.
export interface UserContextType {
  usuarioLogueado: Usuario | null;
  mensaje: string;
  cargandoSesion: boolean;
  registrarUsuario: (
    nombre: string,
    nickname: string,
    password: string,
    tipo: 'jugador' | 'anfitrion',
  ) => Promise<void>;
  loguearse: (nickname: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  limpiarMensaje: () => void;
  /** Vuelve a pedir /auth/me: usar después de editar la cuenta o los perfiles propios. */
  refrescarSesion: () => Promise<void>;
  esJugador: boolean;
  esAnfitrion: boolean;
  /** Rol del usuario de la sesión. Para otros ids devuelve 'usuario': el contexto no conoce a los demás. */
  rolDe: (id: number) => Rol;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [mensaje, setMensaje] = useState('');
  // Cambia con cada login/logout: descarta respuestas de /auth/me que llegan tarde.
  const sessionVersion = useRef(0);

  const clearSession = useCallback(() => {
    sessionVersion.current += 1;
    setSession(null);
  }, []);

  useEffect(() => {
    // Listener global necesario: el evento lo emite services/api.ts, fuera del árbol de React.
    window.addEventListener(SESSION_EXPIRED_EVENT, clearSession);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, clearSession);
  }, [clearSession]);

  // Al iniciar solo se valida la sesión del usuario actual (la cookie httpOnly viaja sola).
  useEffect(() => {
    let active = true;
    const version = sessionVersion.current;

    const restaurarSesion = async () => {
      try {
        const s = await api<Session>('/auth/me');
        if (active && version === sessionVersion.current) {
          setSession({ usuario: s.usuario, roles: s.roles });
        }
      } catch (error) {
        // Un 401 es simplemente "no hay sesión": cualquier otro fallo se informa.
        if (active && !(error instanceof ApiError && error.status === 401)) {
          setMensaje('No se pudo conectar con el servidor. Reintentá al iniciar sesión.');
        }
      } finally {
        if (active) setCargandoSesion(false);
      }
    };
    void restaurarSesion();

    return () => {
      active = false;
    };
  }, []);

  const refrescarSesion = useCallback(async () => {
    const version = sessionVersion.current;
    const s = await api<Session>('/auth/me');
    if (version === sessionVersion.current) {
      setSession({ usuario: s.usuario, roles: s.roles });
    }
  }, []);

  const limpiarMensaje = useCallback(() => {
    setMensaje('');
  }, []);

  const registrarUsuario = async (
    nombreUsuario: string,
    nickname: string,
    contrasena: string,
    tipo: 'jugador' | 'anfitrion',
  ) => {
    await api('/auth/register', 'POST', {
      nombreUsuario,
      nickname,
      contrasena,
      tipo,
    });
    setMensaje('Cuenta creada. Ya podés iniciar sesión.');
  };

  const loguearse = async (nickname: string, contrasena: string) => {
    // El token queda en la cookie httpOnly que setea el backend: acá no se guarda nada.
    const s = await api<Session>('/auth/login', 'POST', { nickname, contrasena });
    sessionVersion.current += 1;
    setSession({ usuario: s.usuario, roles: s.roles });
    setMensaje(`Bienvenido, ${s.usuario.nickname}.`);
  };

  const logout = async () => {
    try {
      await api('/auth/logout', 'POST');
    } finally {
      clearSession();
      setMensaje('Sesión cerrada.');
    }
  };

  const esJugador = Boolean(session?.roles.jugador);
  const esAnfitrion = Boolean(session?.roles.anfitrion);
  const idSesion = session?.usuario.idUsuario;

  const rolDe = useCallback(
    (id: number): Rol => {
      if (idSesion === undefined || id !== idSesion) return 'usuario';
      if (esAnfitrion) return 'anfitrion';
      return esJugador ? 'jugador' : 'usuario';
    },
    [idSesion, esAnfitrion, esJugador],
  );

  return (
    <UserContext.Provider
      value={{
        usuarioLogueado: session?.usuario ?? null,
        mensaje,
        cargandoSesion,
        registrarUsuario,
        loguearse,
        logout,
        limpiarMensaje,
        refrescarSesion,
        esJugador,
        esAnfitrion,
        rolDe,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUser() {
  const value = useContext(UserContext);
  if (!value) {
    throw new Error('useUser debe ser usado dentro de UserProvider');
  }
  return value;
}
