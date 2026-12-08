import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MissionsPage } from '../MissionsPage';
import * as misionService from '../../services/mission.service';
import * as apiModule from '../../services/api';
import * as sessionService from '../../services/session.service';
import * as userContextModule from '../../context/UserContext';
import type { Mision } from '../../interfaces';
import type { SessionDetailDTO } from '../../services/session.service';

vi.mock('../../services/mission.service');
vi.mock('../../services/api');
vi.mock('../../services/session.service');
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
  rolDe: () => 'anfitrion',
  login: vi.fn(),
  logout: vi.fn(),
  verificarRol: vi.fn(),
};

describe('MissionsPage - Interfaz y Validaciones', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userContextModule.useUser).mockReturnValue(mockHostUser as unknown as UseUserReturn);
    const mockMisionesData: Mision[] = [
      {
        idPartida: 1,
        numSesion: 1,
        numMision: 1,
        descripcion: 'Misión de prueba',
        dineroTotal: 100,
        xpTotal: 50,
        dineroOtorgadoAJugadores: 0,
        xpOtorgadoJugadores: 0,
        asistenciaGrupoGrande: 0,
        estado: false,
      },
    ];
    vi.mocked(misionService.getMissions).mockResolvedValue(mockMisionesData);
    vi.mocked(apiModule.api).mockResolvedValue([]);
  });

  it('renderiza la misión pendiente y muestra los totales', async () => {
    render(<MissionsPage />);
    await waitFor(() => expect(screen.getByText('Gestión de Misiones')).toBeInTheDocument());
    expect(screen.getByText('Pendiente')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Completar' })).toBeInTheDocument();
  });

  it('confirma mostrando el reparto en partes iguales y completa sin enviar montos', async () => {
    vi.mocked(sessionService.getSession).mockResolvedValue({
      participantes: [
        { idPersonaje: 1, nombre: 'Arwen', dioKarma: false },
        { idPersonaje: 2, nombre: 'Gimli', dioKarma: false },
        { idPersonaje: 3, nombre: 'Frodo', dioKarma: false },
      ],
    } as unknown as SessionDetailDTO);
    vi.mocked(misionService.completeMission).mockResolvedValue({} as unknown as Mision);
    render(<MissionsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Completar' }));

    // floor(100 / 3) = 33 de oro y floor(50 / 3) = 16 de XP.
    expect(await screen.findByText(/Cada uno recibe 33 de oro y 16 de XP/)).toBeInTheDocument();
    expect(screen.getByText('Gimli')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Completar misión' }));
    await waitFor(() => expect(misionService.completeMission).toHaveBeenCalledWith(1, 1, 1));
  });

  it('advierte y no llama al backend si la sesión no tiene participantes', async () => {
    vi.mocked(sessionService.getSession).mockResolvedValue({
      participantes: [],
    } as unknown as SessionDetailDTO);
    render(<MissionsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Completar' }));

    expect(await screen.findByText(/no tiene participantes/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(misionService.completeMission).not.toHaveBeenCalled();
  });

  it('muestra cartel de advertencia en español abajo al intentar crear misión sin seleccionar sesión', async () => {
    const { fireEvent } = await import('@testing-library/react');
    render(<MissionsPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Crear Misión' })).toBeInTheDocument(),
    );

    expect(screen.queryByLabelText(/Número Misión:/i)).not.toBeInTheDocument();

    const inputDesc = screen.getByLabelText(/Descripción:/i);
    fireEvent.change(inputDesc, { target: { value: 'Misión de prueba' } });

    const form = screen.getByRole('heading', { name: 'Crear Misión' }).closest('form')!;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(
        screen.getAllByText(/Debes seleccionar una sesión en curso para crear la misión/i)[0],
      ).toBeInTheDocument();
    });

    if (misionService.createMission) expect(misionService.createMission).not.toHaveBeenCalled();
  });

  it('traduce el error de Too small del backend y lo muestra en el cartel de advertencia de Crear Misión', async () => {
    vi.mocked(apiModule.api).mockImplementation(async (path: string) => {
      if (path === '/sesiones') {
        return [
          { idPartida: 1, numSesion: 1, estadoSesion: 1, duracionSesion: 60, cantJugadores: 2 },
        ];
      }
      if (path === '/partidas') {
        return [{ idPartida: 1, nombre: 'Partida Alfa', idUsuarioAnfitrion: 1 }];
      }
      return [];
    });
    const errRejection = new Error(
      'idPartida: Too small: expected number to be >0; numSesion: Too small: expected number to be >0',
    );
    vi.mocked(misionService.createMission).mockRejectedValue(errRejection);

    const { fireEvent } = await import('@testing-library/react');
    render(<MissionsPage />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Crear Misión' })).toBeInTheDocument(),
    );

    const selectSesion = screen.getByLabelText(/Sesión en Curso:/i);
    fireEvent.change(selectSesion, { target: { value: '1-1' } });

    const inputDesc = screen.getByLabelText(/Descripción:/i);
    fireEvent.change(inputDesc, { target: { value: 'Misión con error' } });

    const form = screen.getByRole('heading', { name: 'Crear Misión' }).closest('form')!;
    fireEvent.submit(form);

    await waitFor(() => {
      expect(
        screen.getAllByText(/Debes seleccionar una sesión en curso para crear la misión/i)[0],
      ).toBeInTheDocument();
    });
  });
});
