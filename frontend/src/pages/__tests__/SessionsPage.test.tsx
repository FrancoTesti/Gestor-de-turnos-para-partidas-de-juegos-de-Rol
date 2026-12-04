import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SessionsPage } from '../SessionsPage';
import * as sesionService from '../../services/session.service';
import * as misionService from '../../services/mission.service';
import * as apiModule from '../../services/api';
import * as userContextModule from '../../context/UserContext';
import type { Mision, Sesion } from '../../interfaces';

vi.mock('../../services/session.service');
vi.mock('../../services/mission.service');
vi.mock('../../services/api');
vi.mock('../../context/UserContext', async (importOriginal) => {
  const actual = await importOriginal<typeof userContextModule>();
  return {
    ...actual,
    useUser: vi.fn(),
  };
});

type UseUserReturn = ReturnType<typeof userContextModule.useUser>;

const mockHostUser = {
  usuarioLogueado: { idUsuario: 1, nickname: 'Anfitrion' },
  esAnfitrion: true,
  esJugador: false,
  logout: vi.fn(),
};

const mockPlayerUser = {
  usuarioLogueado: { idUsuario: 7, nickname: 'Jugador' },
  esAnfitrion: false,
  esJugador: true,
  logout: vi.fn(),
};

const partidas = [
  { idPartida: 1, nombre: 'Campaña test', idUsuarioAnfitrion: 1 },
  { idPartida: 2, nombre: 'Mesa ajena', idUsuarioAnfitrion: 9 },
];
const apiPorRuta =
  (personajes: unknown[] = []) =>
  (path: string) =>
    Promise.resolve(path === '/partidas' ? partidas : path === '/personajes' ? personajes : []);

describe('SessionsPage - Flujo de estados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userContextModule.useUser).mockReturnValue(mockHostUser as unknown as UseUserReturn);
    const mockSesiones: Sesion[] = [
      { idPartida: 1, numSesion: 1, estadoSesion: 0, duracionSesion: 60, cantJugadores: 2 },
    ];
    vi.mocked(sesionService.getSessions).mockResolvedValue(mockSesiones);
    vi.mocked(misionService.getMissions).mockResolvedValue([]);
    vi.mocked(apiModule.api).mockImplementation(apiPorRuta());
  });

  it('renderiza la lista de sesiones y muestra el estado Planificada', async () => {
    render(<SessionsPage />);
    await waitFor(() => expect(screen.getByText('Gestión de Sesiones')).toBeInTheDocument());
    expect(screen.getByText('Planificada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ver detalle/i })).toBeInTheDocument();
    // Un anfitrión no necesita los personajes hasta abrir un detalle.
    expect(apiModule.api).not.toHaveBeenCalledWith('/personajes');
  });

  it('muestra misión, oro y XP en la tabla sin necesidad de abrir un detalle', async () => {
    vi.mocked(misionService.getMissions).mockResolvedValue([
      {
        idPartida: 1,
        numSesion: 1,
        numMision: 1,
        descripcion: 'Rescatar al herrero',
        estado: true,
        dineroOtorgadoAJugadores: 150,
        xpOtorgadoJugadores: 40,
      },
      {
        idPartida: 1,
        numSesion: 1,
        numMision: 2,
        descripcion: 'Pendiente',
        estado: false,
        dineroOtorgadoAJugadores: 999,
        xpOtorgadoJugadores: 999,
      },
    ] as unknown as Mision[]);
    render(<SessionsPage />);
    expect(await screen.findByText('Rescatar al herrero')).toBeInTheDocument();
    expect(screen.getByText(/150 Monedas/)).toBeInTheDocument();
    expect(screen.getByText(/40 XP/)).toBeInTheDocument();
  });

  it('un jugador solo ve las sesiones de las partidas donde tiene un personaje', async () => {
    vi.mocked(userContextModule.useUser).mockReturnValue(
      mockPlayerUser as unknown as UseUserReturn,
    );
    vi.mocked(sesionService.getSessions).mockResolvedValue([
      { idPartida: 1, numSesion: 1, estadoSesion: 0, duracionSesion: 60, cantJugadores: 2 },
      { idPartida: 2, numSesion: 5, estadoSesion: 1, duracionSesion: 60, cantJugadores: 2 },
    ]);
    vi.mocked(apiModule.api).mockImplementation(
      apiPorRuta([
        { idPersonaje: 3, idUsuarioJugador: 7, idPartida: 2 },
        { idPersonaje: 4, idUsuarioJugador: 8, idPartida: 1 },
      ]),
    );
    render(<SessionsPage />);
    expect(await screen.findByText('Mesa ajena')).toBeInTheDocument();
    expect(screen.queryByText('Campaña test')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Ver detalle/i })).toHaveLength(1);
  });

  it('un jugador sin personajes no ve sesiones de otras partidas', async () => {
    vi.mocked(userContextModule.useUser).mockReturnValue(
      mockPlayerUser as unknown as UseUserReturn,
    );
    render(<SessionsPage />);
    await waitFor(() => expect(screen.getByText('Gestión de Sesiones')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: /Ver detalle/i })).not.toBeInTheDocument();
  });

  it('muestra el error y permite reintentar si falla la carga inicial', async () => {
    vi.mocked(sesionService.getSessions).mockRejectedValueOnce(new Error('Sin conexión'));
    const { fireEvent } = await import('@testing-library/react');
    render(<SessionsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Planificada')).toBeInTheDocument();
  });

  it('muestra cartel de advertencia en español abajo al crear sesión cuando el número de sesión es demasiado grande', async () => {
    vi.mocked(apiModule.api).mockImplementation(async (path: string) => {
      if (path === '/partidas') {
        return [{ idPartida: 1, nombre: 'Campaña test', idUsuarioAnfitrion: 1 }];
      }
      return [];
    });

    const { fireEvent } = await import('@testing-library/react');
    render(<SessionsPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Crear Sesión' })).toBeInTheDocument(),
    );

    const selectPartida = screen.getByRole('combobox');
    fireEvent.change(selectPartida, { target: { value: '1' } });

    const inputNumSesion = screen.getByLabelText(/Número Sesión:/i);
    fireEvent.change(inputNumSesion, { target: { value: '324235423542354325' } });

    const form = screen.getByRole('heading', { name: 'Crear Sesión' }).closest('form')!;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(
        screen.getAllByText(/El número de sesión es demasiado grande/i)[0],
      ).toBeInTheDocument();
      expect(screen.getAllByText(/2.147.483.647/i)[0]).toBeInTheDocument();
    });

    if (sesionService.createSession) expect(sesionService.createSession).not.toHaveBeenCalled();
  });

  it('traduce el error del backend y lo muestra en el cartel de advertencia de Crear Sesión', async () => {
    vi.mocked(apiModule.api).mockImplementation(async (path: string) => {
      if (path === '/partidas') {
        return [{ idPartida: 1, nombre: 'Campaña test', idUsuarioAnfitrion: 1 }];
      }
      return [];
    });
    const errRejection = new Error(
      'numSesion: Too big: expected int to be <=9007199254740991; numSesion: Too big: expected number to be <=2147483647',
    );
    vi.mocked(sesionService.createSession).mockRejectedValue(errRejection);

    const { fireEvent } = await import('@testing-library/react');
    render(<SessionsPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Crear Sesión' })).toBeInTheDocument(),
    );

    const selectPartida = screen.getByRole('combobox');
    fireEvent.change(selectPartida, { target: { value: '1' } });

    const inputNumSesion = screen.getByLabelText(/Número Sesión:/i);
    fireEvent.change(inputNumSesion, { target: { value: '10' } });

    const btnCrear = screen.getByRole('button', { name: 'Crear Sesión' });
    fireEvent.click(btnCrear);

    await waitFor(() => {
      expect(
        screen.getAllByText(/El número de sesión es demasiado grande/i)[0],
      ).toBeInTheDocument();
    });
  });
});
