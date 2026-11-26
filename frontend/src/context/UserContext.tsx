import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Usuario, Jugador, Anfitrion } from '../interfaces';
import { api, ApiError, SESSION_EXPIRED_EVENT } from '../services/api';

interface Session {
  token?: string;
  usuario: Usuario;
  roles: {
    idUsuario: number;
    jugador: boolean;
    anfitrion: boolean;
  };
}

export interface UserContextType {
  usuarios: Usuario[];
  jugadores: Jugador[];
  anfitriones: Anfitrion[];
  usuarioLogueado: Usuario | null;
  mensaje: string;
  cargandoSesion: boolean;
  registrarUsuario: (
    nombre: string,
    nickname: string,
    password: string,
    tipo: 'jugador' | 'anfitrion'
  ) => Promise<void>;
  loguearse: (nickname: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  limpiarMensaje: () => void;
  recargar: () => Promise<void>;
  rolDe: (id: number) => 'jugador' | 'anfitrion' | 'usuario';
  esJugador: boolean;
  esAnfitrion: boolean;
  tieneRolJugador: (id?: number) => boolean;
  tieneRolAnfitrion: (id?: number) => boolean;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [jugadores, setJugadores] = useState<Jugador[]>([]);
  const [anfitriones, setAnfitriones] = useState<Anfitrion[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [mensaje, setMensaje] = useState('');
  const sessionVersion = useRef(0);

  const clearSession = useCallback(() => {
    sessionVersion.current += 1;
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('auth_token');
    }
    setSession(null);
    setUsuarios([]);
    setJugadores([]);
    setAnfitriones([]);
  }, []);

  useEffect(() => {
    const expired = () => {
      clearSession();
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  }, [clearSession]);

  // Carga bajo demanda solo cuando una vista necesita el listado completo
  const recargar = useCallback(async () => {
    const version = sessionVersion.current;
    try {
      const [u, j, a] = await Promise.all([
        api<Usuario[]>('/usuarios'),
        api<Jugador[]>('/jugadores'),
        api<Anfitrion[]>('/anfitriones'),
      ]);
      if (version !== sessionVersion.current) return;
      setUsuarios(u);
      setJugadores(j);
      setAnfitriones(a);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              usuario: u.find((x) => x.idUsuario === prev.usuario.idUsuario) ?? prev.usuario,
            }
          : null
      );
    } catch {
      // Ignorar si falla la recarga secundaria
    }
  }, []);

  // Al iniciar, solo validamos la sesión del usuario actual (/auth/me), no todos los usuarios de la BD
  useEffect(() => {
    let active = true;
    const version = sessionVersion.current;

    api<Session>('/auth/me')
      .then((s) => {
        if (active && version === sessionVersion.current) {
          setSession(s);
          void recargar();
        }
      })
      .catch((error) => {
        if (active && !(error instanceof ApiError && error.status === 401)) {
          setMensaje('No se pudo conectar con el servidor. Reintentá al iniciar sesión.');
        }
      })
      .finally(() => {
        if (active) {
          setCargandoSesion(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const limpiarMensaje = useCallback(() => {
    setMensaje('');
  }, []);

  const registrarUsuario = async (
    nombreUsuario: string,
    nickname: string,
    contrasena: string,
    tipo: 'jugador' | 'anfitrion'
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
    const s = await api<Session>('/auth/login', 'POST', { nickname, contrasena });
    sessionVersion.current += 1;
    if (s.token && typeof localStorage !== 'undefined') {
      localStorage.setItem('auth_token', s.token);
    }
    setSession(s);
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

  const tieneRolJugador = useCallback(
    (id?: number) => {
      const targetId = id ?? session?.usuario?.idUsuario;
      if (!targetId) return false;
      if (session?.usuario?.idUsuario === targetId) {
        return !!session?.roles?.jugador;
      }
      return jugadores.some((j) => j.idUsuario === targetId);
    },
    [jugadores, session]
  );

  const tieneRolAnfitrion = useCallback(
    (id?: number) => {
      const targetId = id ?? session?.usuario?.idUsuario;
      if (!targetId) return false;
      if (session?.usuario?.idUsuario === targetId) {
        return !!session?.roles?.anfitrion;
      }
      return anfitriones.some((a) => a.idUsuario === targetId);
    },
    [anfitriones, session]
  );

  const esJugador = session?.usuario ? tieneRolJugador(session.usuario.idUsuario) : false;
  const esAnfitrion = session?.usuario ? tieneRolAnfitrion(session.usuario.idUsuario) : false;

  const rolDe = useCallback(
    (id: number) => {
      if (tieneRolAnfitrion(id)) return 'anfitrion';
      if (tieneRolJugador(id)) return 'jugador';
      return 'usuario';
    },
    [tieneRolAnfitrion, tieneRolJugador]
  );

  return (
    <UserContext.Provider
      value={{
        usuarios,
        jugadores,
        anfitriones,
        usuarioLogueado: session?.usuario ?? null,
        mensaje,
        cargandoSesion,
        registrarUsuario,
        loguearse,
        logout,
        limpiarMensaje,
        rolDe,
        recargar,
        esJugador,
        esAnfitrion,
        tieneRolJugador,
        tieneRolAnfitrion,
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
